#!/usr/bin/env python3
"""Room server for online play. Python 3.10+, standard library only.

The game runs in lockstep: every client computes the same match, so this server
never simulates anything. It gives each action a tick, sends the same ticks to
both players 60 times a second, and keeps enough history for a player to join
late or reconnect. README.md describes the parts.

    python3 server/rooms.py --origin https://example.com --port 3070
    python3 server/rooms.py --site .          # local play at http://127.0.0.1:3070
"""
import argparse, asyncio, base64, collections, hashlib, hmac, json, os, re, secrets, signal, sqlite3, struct, sys, time
from pathlib import Path

TICK_HZ = 60
MAX_PLAYERS = 2
MAX_ROOMS = 60
MAX_SOCKETS = 200
MAX_SOCKETS_PER_IP = 20
FRAME_MAX = 4096                  # what a client may send, snapshots aside
SNAPSHOT_MAX = 256 * 1024
SNAPSHOT_EVERY = 30 * TICK_HZ     # ticks of history kept before asking for a new snapshot
MAX_LEAD = 2 * TICK_HZ            # how far ahead a client may place an action
SILENCE = 10                      # seconds without a frame before a socket counts as lost
GRACE = 10                        # seconds a player may be away during a match
GRACE_ALONE = 300                 # the same while waiting, e.g. to send the code from another app
WAIT_MAX = 1800                   # seconds a room may stay open with nobody else coming
TICKET_TTL = 60
TOKEN_TTL = 30 * 86400
POLL_MS = 1000
CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ'   # the game's keypad has letters only; no I, L, O

now_ms = lambda: int(time.time() * 1000)
b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b'=').decode()
unb64 = lambda s: base64.urlsafe_b64decode(s + '=' * (-len(s) % 4))


class Refused(Exception):
    """An answer the game understands: HTTP status, error code, message."""
    def __init__(self, status, code, message='', **more):
        super().__init__(code)
        self.status, self.body = status, {'error': code, 'message': message or code, **more}


# --- ECDSA P-256, verification only -----------------------------------------------------------

P = 2**256 - 2**224 + 2**192 + 2**96 - 1
N = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551
B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b
G = (0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296,
     0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5, 1)

def ec_double(p):
    x, y, z = p
    if not y or not z: return (0, 1, 0)
    d = z * z % P; g = y * y % P; b = x * g % P; a = 3 * (x - d) * (x + d) % P
    x3 = (a * a - 8 * b) % P
    return x3, (a * (4 * b - x3) - 8 * g * g) % P, ((y + z) ** 2 - g - d) % P

def ec_add(p, q):
    if not p[2]: return q
    if not q[2]: return p
    (x1, y1, z1), (x2, y2, z2) = p, q
    z1z1 = z1 * z1 % P; z2z2 = z2 * z2 % P
    u1 = x1 * z2z2 % P; u2 = x2 * z1z1 % P; s1 = y1 * z2 * z2z2 % P; s2 = y2 * z1 * z1z1 % P
    if u1 == u2: return ec_double(p) if s1 == s2 else (0, 1, 0)
    h = (u2 - u1) % P; r = (s2 - s1) % P; h2 = h * h % P; h3 = h * h2 % P; v = u1 * h2 % P
    x3 = (r * r - h3 - 2 * v) % P
    return x3, (r * (v - x3) - s1 * h3) % P, h * z1 * z2 % P

def ec_verify(x, y, message, sig):
    if len(sig) != 64 or not (0 <= x < P and 0 <= y < P) or (y * y - x * x * x + 3 * x - B) % P: return False
    r, s = int.from_bytes(sig[:32], 'big'), int.from_bytes(sig[32:], 'big')
    if not (0 < r < N and 0 < s < N): return False
    w = pow(s, -1, N); q = (x, y, 1); both = ec_add(G, q); at = (0, 1, 0)
    u1 = int.from_bytes(hashlib.sha256(message).digest(), 'big') * w % N; u2 = r * w % N
    for i in range(255, -1, -1):
        at = ec_double(at); a, b = u1 >> i & 1, u2 >> i & 1
        if a or b: at = ec_add(at, both if a and b else G if a else q)
    return bool(at[2]) and at[0] * pow(at[2], -2, P) % P % N == r


# --- frames: LEB128 varints and length-prefixed UTF-8 ------------------------------------------

def varint(n):
    out = bytearray()
    while n > 127: out.append(n & 127 | 128); n >>= 7
    out.append(n)
    return bytes(out)

def text(s):
    b = s.encode()
    return varint(len(b)) + b

class Reader:
    def __init__(self, data, at=0): self.data, self.at = data, at

    def take(self, n):
        if n < 0 or self.at + n > len(self.data): raise ValueError('short frame')
        self.at += n
        return self.data[self.at - n:self.at]

    def byte(self): return self.take(1)[0]

    def varint(self):
        n = shift = 0
        while True:
            b = self.byte(); n |= (b & 127) << shift; shift += 7
            if b < 128: return n
            if shift > 63: raise ValueError('long varint')

    def blob(self): return self.take(self.varint())

def fnv1a(data):
    h = 0xcbf29ce484222325
    for b in data: h = (h ^ b) * 0x100000001b3 & 0xffffffffffffffff
    return h

# server to client
WELCOME, STATES, ACK, PONG = 0x81, 0x93, 0x86, 0x87
JOINED, AWAY, BACK, LEFT, ERROR = 0x88, 0x89, 0x8a, 0x8b, 0x8f
SYNC, TICKS, WANT_SNAPSHOT = 0xe4, 0xe3, 0xe2
# client to server
HELLO, PING, ACTION, SNAPSHOT, TIMED_ACTION, STATE_HASH = 1, 7, 10, 12, 13, 14
LEAVING = struct.pack('>H', 4003)     # close code of a player who quits; any other may come back
# reasons in an ERROR frame
BAD_TICKET, ROOM_FULL, VERSION_MISMATCH, RATE_LIMITED, BAD_FRAME, REPLACED, ENDED = 1, 2, 3, 5, 7, 8, 14


# --- rooms ---------------------------------------------------------------------------------------

class Member:
    def __init__(self, slot, player):
        self.slot, self.player = slot, player
        self.seq = 0              # last action taken from this player
        self.last_tick = 0        # its tick, so that a player's actions stay in order
        self.socket = None
        self.away_until = None


class Room:
    def __init__(self, hub, code):
        self.hub, self.code = hub, code
        self.epoch = secrets.randbits(52) | 1
        self.started = now_ms()
        self.members = {}         # slot -> Member
        self.slots = self.rev = 0
        self.schema = None
        self.tick = 0
        self.planned = {}         # tick -> [encoded action]
        self.base, self.snapshot = 0, b''    # history starts after this tick, from this state
        self.history = []         # one encoded tick each
        self.hashes = {}          # tick -> {slot: hash}
        self.wanted = None        # (tick, hash) of the snapshot asked for
        self.stale = set()        # slots whose game drifted from the others'
        self.closed = False       # a player left the match: nobody else may join
        self.expires = time.monotonic() + TICKET_TTL
        self.task = None

    def note(self, message):
        if self.hub.verbose: log(f'{self.code}: {message} at tick {self.tick}')

    def find(self, player): return next((m for m in self.members.values() if m.player == player), None)

    def connected(self): return [m for m in self.members.values() if m.socket]

    def broadcast(self, frame, but=None):
        for m in self.connected():
            if m is not but: m.socket.send(frame)

    def roster(self, kind, member, more=b''):
        self.rev += 1
        self.broadcast(bytes((0, kind)) + varint(self.rev) + varint(member.slot) + more, but=member)

    def plan(self, member, args, tick=0, seq=None):
        tick = max(self.tick + 1, member.last_tick, min(tick, self.tick + MAX_LEAD))
        member.last_tick = tick
        self.planned.setdefault(tick, []).append(b''.join((
            varint(now_ms()), secrets.token_bytes(4), text(member.player), varint(member.seq if seq is None else seq), args)))

    def enter(self, socket, player, schema):
        """Seat a player whose ticket is good. Returns an ERROR reason, or None."""
        member = self.find(player)
        if self.closed or (not member and len(self.members) >= MAX_PLAYERS): return ROOM_FULL
        if self.schema is None: self.schema = schema
        if self.schema != schema: return VERSION_MISMATCH
        fresh = member is None
        if fresh:
            self.slots += 1
            member = self.members[self.slots] = Member(self.slots, player)
            for m in self.members.values():      # the match is on: the long wait is over
                if m.away_until: m.away_until = min(m.away_until, time.monotonic() + 3 * GRACE)
        elif member.socket:
            member.socket.fail(REPLACED, 'this player joined from another page')
        member.socket, member.away_until = socket, None
        self.roster(JOINED if fresh else BACK, member, text(player) + text('') if fresh else b'')
        socket.room, socket.member = self, member
        self.note(f'player {member.slot} {"joined" if fresh else "is back"}')
        socket.send(b''.join((bytes((0, WELCOME)), varint(member.slot), varint(self.epoch), varint(self.rev), b'\0', varint(now_ms()), b'\0',
                              varint(len(self.members)), *(varint(m.slot) + text(m.player) + b'\0\0\0' for m in self.members.values()), b'\0')))
        socket.send(bytes((1, STATES, 1)) + varint(self.started) + b'\0')
        self.sync(member)
        if fresh: self.plan(member, b'\x01' + text('~join') + text(''))
        if not self.task: self.task = asyncio.create_task(self.run())
        return None

    def sync(self, member, replaced=False):
        """Send the whole game so far: the last snapshot and every tick after it."""
        member.socket.send(b''.join((bytes((0, SYNC, replaced)), varint(self.base), varint(member.seq), varint(len(self.snapshot)), self.snapshot,
                                     varint(len(self.history)), *self.history)))

    def lost(self, member, socket, left):
        if member.socket is not socket: return
        member.socket = None
        if left: return self.leave(member)
        member.away_until = time.monotonic() + (GRACE if len(self.members) > 1 else GRACE_ALONE)
        self.roster(AWAY, member); self.note(f'player {member.slot} lost the connection')

    def leave(self, member):
        if self.members.pop(member.slot, None) is None: return
        self.closed = True
        self.roster(LEFT, member); self.note(f'player {member.slot} left')
        self.plan(member, b'\x01' + text('~leave') + text(''))

    def act(self, member, r, timed):
        seq = r.varint(); tick = r.varint() if timed else 0; strict = r.byte() & 1 if timed else 0
        start, count = r.at, r.varint()
        if not 1 <= count <= 8: raise ValueError('actions')
        for i in range(2 * count):
            if r.blob().startswith(b'~') and i % 2 == 0: raise ValueError('reserved name')
        if seq <= member.seq: return             # sent again after a reconnect
        member.seq = seq
        if strict and tick <= self.tick: return member.socket.send(bytes((0, ACK, 0)) + varint(seq) + b'\0' + text('late'))
        self.plan(member, r.data[start:r.at], tick)

    def check(self, member, tick, value):
        """Both games must agree. An agreed state may become the next snapshot."""
        if not self.base < tick <= self.tick: return
        seen = self.hashes.setdefault(tick, {}); seen[member.slot] = value
        while len(self.hashes) > 8: del self.hashes[min(self.hashes)]
        here = self.connected()
        if self.wanted or len(here) < len(self.members) or not all(m.slot in seen for m in here): return
        first = min(here, key=lambda m: m.slot)
        drifted = {m.slot for m in here if seen[m.slot] != seen[first.slot]}
        if drifted: log(f'{self.code}: games differ at tick {tick}')
        if drifted or tick - self.base >= SNAPSHOT_EVERY:
            self.stale |= drifted; self.wanted = tick, seen[first.slot], time.monotonic() + 5
            first.socket.send(bytes((0, WANT_SNAPSHOT)) + varint(tick) + varint(SNAPSHOT_MAX))

    def take_snapshot(self, tick, data):
        if not self.wanted or self.wanted[0] != tick or fnv1a(data) != self.wanted[1]: return
        self.wanted = None
        del self.history[:tick - self.base]
        self.base, self.snapshot = tick, data; self.note(f'snapshot of {len(data)} bytes, tick {tick}')
        for slot in self.stale:
            if (m := self.members.get(slot)) and m.socket: self.sync(m, replaced=True)
        self.stale.clear()

    async def run(self):
        start = time.monotonic()
        try:
            while self.members or self.planned:
                now = time.monotonic(); due = int((now - start) * TICK_HZ) - self.tick
                if due > 0:
                    first, ticks = self.tick + 1, []
                    for _ in range(min(due, TICK_HZ)):
                        self.tick += 1; actions = self.planned.pop(self.tick, ())
                        ticks.append(varint(len(actions)) + b''.join(actions))
                    self.history += ticks
                    self.broadcast(b''.join((bytes((0, TICKS)), varint(first), varint(len(ticks)), *ticks)))
                    for m in list(self.members.values()):
                        if m.away_until and now > m.away_until: self.leave(m)
                    if self.wanted and now > self.wanted[2]: self.wanted = None
                    if self.slots == 1 and self.tick > WAIT_MAX * TICK_HZ:
                        for m in self.connected(): m.socket.fail(ENDED, 'nobody else came')
                        self.members.clear()
                await asyncio.sleep(max(0.001, start + (self.tick + 1) / TICK_HZ - time.monotonic()))
        finally:
            for m in self.connected(): m.socket.close(1012)
            self.hub.rooms.pop(self.code, None)
            log(f'{self.code}: closed after {self.tick // TICK_HZ} s, {len(self.hub.rooms)} rooms left')


# --- WebSocket -------------------------------------------------------------------------------------

class Socket:
    def __init__(self, hub, reader, writer):
        self.hub, self.reader, self.writer = hub, reader, writer
        self.room = self.member = None
        self.open, self.left = True, False
        self.budget, self.refilled = 240.0, time.monotonic()

    def send(self, data, op=2):
        if not self.open: return
        n = len(data)
        head = bytes((0x80 | op, n)) if n < 126 else struct.pack('>BBH', 0x80 | op, 126, n) if n < 65536 else struct.pack('>BBQ', 0x80 | op, 127, n)
        self.writer.write(head + data)
        if self.writer.transport.get_write_buffer_size() > 1 << 20: self.open = False; self.writer.transport.abort()

    def close(self, code=1000):
        if not self.open: return
        self.send(struct.pack('>H', code), 8); self.open = False; self.writer.close()

    def fail(self, reason, message):
        self.send(bytes((0, ERROR, reason)) + text(message)); self.close()

    async def message(self):
        """The next binary message, or None once the socket is closed."""
        whole, limit = b'', SNAPSHOT_MAX + 64 if self.member else 8192
        while True:
            a, b = await self.reader.readexactly(2); n = b & 127; op = a & 15
            if n == 126: n, = struct.unpack('>H', await self.reader.readexactly(2))
            elif n == 127: n, = struct.unpack('>Q', await self.reader.readexactly(8))
            if not b & 128 or a & 0x70 or n + len(whole) > limit or (op > 7 and n > 125): self.close(1009); return None
            if not self.allow(): self.fail(RATE_LIMITED, 'too many frames'); return None
            mask = await self.reader.readexactly(4); data = await self.reader.readexactly(n)
            if n: data = (int.from_bytes(data, 'little') ^ int.from_bytes((mask * (n // 4 + 1))[:n], 'little')).to_bytes(n, 'little')
            if op == 8:
                self.left = data[:2] == LEAVING; self.close(); return None
            if op == 9: self.send(data, 10)
            elif op == 1: self.close(1003); return None
            elif op in (0, 2):
                whole += data
                if a & 128: return whole

    def allow(self):
        now = time.monotonic()
        self.budget = min(240.0, self.budget + (now - self.refilled) * 120) - 1; self.refilled = now
        return self.budget >= 0

    async def serve(self, code):
        try:
            while self.open:
                data = await asyncio.wait_for(self.message(), SILENCE)
                if data is None: break
                r = Reader(data)
                if r.byte() not in (0, 1): raise ValueError('channel')
                kind = r.byte(); me, room = self.member, self.room
                if len(data) > FRAME_MAX and kind != SNAPSHOT: raise ValueError('too large')
                if kind == HELLO and not me:
                    r.byte(); ticket = self.hub.unseal('ticket', r.blob().decode()); r.varint(); r.varint()
                    room = self.hub.rooms.get(code)
                    if not ticket or ticket['room'] != code or not room: self.fail(BAD_TICKET, 'the ticket is not valid for this room'); break
                    # what is left is the client's list of shared values, then one byte of flags
                    if (reason := room.enter(self, ticket['player'], data[r.at:-1])): self.fail(reason, 'this room cannot take the player'); break
                elif not me: raise ValueError('hello comes first')
                elif kind == PING: self.send(bytes((0, PONG)) + varint(r.varint()) + varint(now_ms()))
                elif kind in (ACTION, TIMED_ACTION): room.act(me, r, kind == TIMED_ACTION)
                elif kind == STATE_HASH: room.check(me, r.varint(), int.from_bytes(r.take(8), 'little'))
                elif kind == SNAPSHOT: room.take_snapshot(r.varint(), bytes(r.blob()))
                elif self.hub.verbose: log(f'{code}: frame {kind} ignored: {data[:40].hex()}')
        except (ValueError, IndexError) as e:
            log(f'{code}: bad frame ({e})'); self.fail(BAD_FRAME, 'the frame could not be read')
        except (asyncio.TimeoutError, asyncio.IncompleteReadError, ConnectionError, OSError): pass
        finally:
            if self.member: self.room.lost(self.member, self, self.left)
            self.close(1001)


# --- HTTP ----------------------------------------------------------------------------------------------

class Hub:
    def __init__(self, args):
        self.origins, self.namespace, self.site, self.verbose = args.origin, args.namespace, args.site, args.verbose
        self.rooms, self.queue = {}, {}
        self.sockets, self.per_ip = set(), collections.Counter()
        self.hits = collections.Counter(); self.hits_reset = 0
        state = Path(args.state).expanduser(); state.mkdir(parents=True, exist_ok=True, mode=0o700)
        secret = state / 'secret'
        if not secret.exists():
            with open(os.open(secret, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as f: f.write(secrets.token_bytes(32))
        self.secret = secret.read_bytes()
        self.db = sqlite3.connect(state / 'players.db', isolation_level=None)
        self.db.executescript('pragma journal_mode=wal; pragma synchronous=off;'
                              'create table if not exists data (device text, key text, value text, version text, saved integer, primary key (device, key))')

    # signed, self-contained strings: challenges, tokens and tickets need no storage
    def seal(self, kind, ttl, **data):
        body = b64(json.dumps({**data, 'exp': int(time.time()) + ttl}, separators=(',', ':')).encode())
        return f'{body}.{b64(hmac.digest(self.secret, f"{kind}.{body}".encode(), "sha256"))}'

    def unseal(self, kind, value):
        body, _, sig = str(value).partition('.')
        if not hmac.compare_digest(sig.encode(), b64(hmac.digest(self.secret, f'{kind}.{body}'.encode(), 'sha256')).encode()): return None
        data = json.loads(unb64(body))
        return data if data['exp'] > time.time() else None

    def limit(self, ip, cost):
        minute = int(time.time() // 60)
        if minute != self.hits_reset: self.hits.clear(); self.hits_reset = minute
        self.hits[ip] += cost
        if self.hits[ip] > 600: raise Refused(429, 'rate_limited', 'too many requests', retry_after_ms=10000)

    def new_room(self):
        for code in [c for c, r in self.rooms.items() if not r.task and time.monotonic() > r.expires]: del self.rooms[code]
        if len(self.rooms) >= MAX_ROOMS: raise Refused(503, 'rooms_unavailable', 'every room is taken', retry_after_ms=10000)
        while True:
            code = ''.join(secrets.choice(CODE_LETTERS) for _ in range(6))
            if code not in self.rooms: break
        room = self.rooms[code] = Room(self, code)
        return room

    def answer(self, path, call, base):
        method, body = call.get('method'), call.get('body') or {}
        if not isinstance(body, dict): raise Refused(400, 'bad_request')
        if path == ['hello', 'challenge']: return {'challenge': self.seal('challenge', 60), 'expires_in': 60, 'providers': []}
        if path == ['hello']: return self.hello(body, base)
        who = self.unseal('token', call.get('token') or '')
        if not who: raise Refused(401, 'unauthorized', 'say hello first', challenge=self.seal('challenge', 60))
        if path[:3] == ['players', 'me', 'data'] and len(path) == 4: return self.data(who['device'], path[3], method, body)
        if path[:2] == ['rooms', 'duel'] and method == 'POST':
            if path[2:] == ['match']: return self.match(who['player'], body)
            if path[2:] == ['connect']: return self.connect(self.new_room(), who['player'], base)
            if len(path) == 4 and path[3] == 'connect':
                room = self.rooms.get(path[2].upper())
                if not room or (room.closed and not room.find(who['player'])): raise Refused(404, 'room_not_found', 'no room has this code')
                if not room.find(who['player']) and len(room.members) >= MAX_PLAYERS: raise Refused(409, 'room_full', 'the room is full')
                return self.connect(room, who['player'], base)
        raise Refused(404, 'not_found', 'no such address')

    def hello(self, body, base):
        try:
            key, sig = body['device']['key'], unb64(body['device']['sig'])
            x, y = unb64(key['x']), unb64(key['y'])
            good = len(x) == len(y) == 32 and self.unseal('challenge', body['challenge']) and \
                ec_verify(int.from_bytes(x, 'big'), int.from_bytes(y, 'big'), b'rive-hello-v1\n' + body['challenge'].encode(), sig)
        except (KeyError, TypeError, ValueError): good = False
        if not good: raise Refused(401, 'bad_challenge', 'the device could not be checked', challenge=self.seal('challenge', 60))
        # Settings belong to the device. The player is new for each page, so two tabs can play each other.
        device = hashlib.sha256(x + y).hexdigest()
        player = 'p_' + base64.b32encode(secrets.token_bytes(17)).decode().lower()[:26]
        return {'attested': False, 'avatar_url': None, 'created': True, 'display_name': '', 'expires_at': int(time.time()) + TOKEN_TTL,
                'home': 'main', 'player_id': player, 'providers': [], 'regions': {'main': base}, 'tier': 'anonymous',
                'token': self.seal('token', TOKEN_TTL, device=device, player=player)}

    def data(self, device, key, method, body):
        if not re.fullmatch(r'[a-z0-9_]{1,40}', key): raise Refused(400, 'bad_request')
        row = self.db.execute('select value, version from data where device = ? and key = ?', (device, key)).fetchone()
        if method == 'GET':
            if not row: raise Refused(404, 'not_found', 'no such key')
            return {'value': json.loads(row[0]), 'version': row[1]}
        if method != 'PUT': raise Refused(405, 'method_not_allowed')
        if 'version' in body and row and body['version'] != row[1]:
            raise Refused(409, 'conflict', 'saved elsewhere since', current={'value': json.loads(row[0]), 'version': row[1]})
        value = json.dumps(body.get('value'), separators=(',', ':'))
        if len(value) > 4096: raise Refused(413, 'too_large')
        if not row:
            keys, = self.db.execute('select count(*) from data where device = ?', (device,)).fetchone()
            rows, = self.db.execute('select count(*) from data').fetchone()
            if keys >= 8 or rows >= 50000: raise Refused(507, 'quota_exceeded')
        version = secrets.token_hex(8)
        self.db.execute('replace into data values (?, ?, ?, ?, ?)', (device, key, value, version, int(time.time())))
        return {'version': version}

    def match(self, player, body):
        now = time.monotonic()
        for t in [t for t, q in self.queue.items() if now - q['seen'] > (30 if q['room'] else 3)]: del self.queue[t]
        ticket = str(body.get('ticket') or ''); mine = self.queue.get(ticket)
        if mine and mine['player'] != player: raise Refused(403, 'bad_ticket')
        if body.get('cancel'): self.queue.pop(ticket, None); return {}
        kind = json.dumps([body.get('attributes'), body.get('schema')], sort_keys=True)
        if not mine:
            if len(self.queue) >= 500: raise Refused(503, 'rooms_unavailable', retry_after_ms=10000)
            ticket = secrets.token_hex(12); mine = self.queue[ticket] = {'player': player, 'kind': kind, 'room': None}
        mine['seen'] = now
        waiting = [q for q in self.queue.values() if q['kind'] == mine['kind'] and not q['room']]
        if not mine['room'] and (other := next((q for q in waiting if q['player'] != player), None)):
            mine['room'] = other['room'] = self.new_room().code
        return {'ticket': ticket, 'waiting': len(waiting), 'min': MAX_PLAYERS, 'max': MAX_PLAYERS, 'poll_ms': POLL_MS,
                **({'room': f'duel/{mine["room"]}'} if mine['room'] else {})}

    def connect(self, room, player, base):
        return {'epoch': str(room.epoch), 'expires_ms': now_ms() + TICKET_TTL * 1000, 'room': f'duel/{room.code}', 'started_ms': room.started,
                'rule': {'frame_max': FRAME_MAX, 'grace_ms': GRACE * 1000, 'latest_hz': 60, 'max_players': MAX_PLAYERS, 'preset': 'shared', 'set_hz': 90, 'values': []},
                'ticket': self.seal('ticket', TICKET_TTL, room=room.code, player=player), 'transports': ['websocket'],
                'url': f'ws{base[4:]}/v1/ns/{self.namespace}/rooms/duel/{room.code}/ws'}

    async def client(self, reader, writer):
        try:
            while await self.request(reader, writer): pass
        except (asyncio.TimeoutError, asyncio.IncompleteReadError, asyncio.LimitOverrunError, ConnectionError, ValueError, OSError): pass
        finally: writer.close()

    async def request(self, reader, writer):
        head = (await asyncio.wait_for(reader.readuntil(b'\r\n\r\n'), 75)).decode('latin-1').split('\r\n')
        verb, target, _ = head[0].split(' ', 2); target = target.partition('?')[0]
        headers = {k.lower(): v.strip() for k, _, v in (line.partition(':') for line in head[1:] if line)}
        origin = headers.get('origin', '')
        ip = headers.get('cf-connecting-ip') or writer.get_extra_info('peername')[0]
        allowed = origin in self.origins or (self.site and origin == 'http://' + headers.get('host', ''))
        api = target.startswith(f'/v1/ns/{self.namespace}/'); path = target.split('/')[4:] if api else []

        if api and verb == 'GET' and headers.get('upgrade', '').lower() == 'websocket':
            if not (allowed and len(path) == 4 and path[:2] == ['rooms', 'duel'] and path[3] == 'ws' and 'sec-websocket-key' in headers):
                self.reply(writer, 403, {'error': 'forbidden'}, origin if allowed else ''); return False
            if len(self.sockets) >= MAX_SOCKETS or self.per_ip[ip] >= MAX_SOCKETS_PER_IP:
                self.reply(writer, 503, {'error': 'rooms_unavailable'}, origin); return False
            accept = base64.b64encode(hashlib.sha1((headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').encode()).digest()).decode()
            writer.write(f'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: {accept}\r\n\r\n'.encode())
            socket = Socket(self, reader, writer); self.sockets.add(socket); self.per_ip[ip] += 1
            try: await socket.serve(path[2])
            finally:
                self.sockets.discard(socket); self.per_ip[ip] -= 1
                if not self.per_ip[ip]: del self.per_ip[ip]
            return False

        size = int(headers.get('content-length') or 0)
        if not 0 <= size <= 16384 or 'transfer-encoding' in headers: self.reply(writer, 413, {'error': 'too_large'}, ''); return False
        raw = await asyncio.wait_for(reader.readexactly(size), 15)
        if self.site and verb == 'GET' and not api: self.static(writer, target)
        elif not api or not allowed: self.reply(writer, 403 if api else 404, {'error': 'forbidden' if api else 'not_found'}, '')
        elif verb == 'OPTIONS': self.reply(writer, 204, None, origin)
        elif verb != 'POST': self.reply(writer, 405, {'error': 'method_not_allowed'}, origin)
        else:
            try:
                self.limit(ip, 10 if path[:1] == ['hello'] or path[2:] == ['connect'] else 1)
                try: call = json.loads(raw)
                except ValueError: call = None
                if not isinstance(call, dict): raise Refused(400, 'bad_request')
                self.reply(writer, 200, self.answer(path, call, origin), origin)
            except Refused as e: self.reply(writer, e.status, e.body, origin)
            except Exception as e: log(f'{"/".join(path)}: {type(e).__name__}: {e}'); self.reply(writer, 500, {'error': 'unavailable', 'message': 'internal error'}, origin)
        await writer.drain()
        return headers.get('connection', '').lower() != 'close'

    def reply(self, writer, status, body, origin):
        data = b'' if body is None else json.dumps(body, separators=(',', ':')).encode()
        cors = f'Access-Control-Allow-Origin: {origin}\r\nAccess-Control-Allow-Headers: content-type\r\nVary: Origin\r\n' if origin else ''
        writer.write(f'HTTP/1.1 {status} -\r\nContent-Type: application/json\r\nContent-Length: {len(data)}\r\nCache-Control: no-store\r\n{cors}\r\n'.encode() + data)

    def static(self, writer, target):
        """Local play only: the files of the folder, never above it or hidden."""
        name = target.lstrip('/'); name += 'index.html' if name[-1:] in ('', '/') else ''; file = self.site / name
        found = re.fullmatch(r'[\w-][\w.-]*(/[\w-][\w.-]*)*', name) and file.is_file(); data = file.read_bytes() if found else b'not found'
        kind = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png'}.get(file.suffix, 'application/octet-stream')
        writer.write(f'HTTP/1.1 {200 if found else 404} -\r\nContent-Type: {kind}\r\nContent-Length: {len(data)}\r\nCache-Control: no-cache\r\n\r\n'.encode() + data)


def log(message): print(message, flush=True)


async def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--port', type=int, default=3070)
    ap.add_argument('--origin', action='append', default=[], help='address of the page that may use this server; repeatable')
    ap.add_argument('--namespace', default='bicycle-kicks', help='the namespace player.js gives to setCloud')
    ap.add_argument('--state', default='~/.local/share/bicycle-kicks', help='folder for the signing secret and saved settings')
    ap.add_argument('--site', type=lambda p: Path(p).resolve(), help='also serve this folder, for local play')
    ap.add_argument('--verbose', action='store_true')
    args = ap.parse_args()
    if not args.origin and not args.site: ap.error('give --origin, or --site for local play')
    hub = Hub(args)
    # Only this machine can reach it; a reverse proxy or tunnel adds HTTPS and the visitor's address.
    server = await asyncio.start_server(hub.client, '127.0.0.1', args.port, limit=65536)
    log(f'listening on 127.0.0.1:{args.port}')
    stop = asyncio.Event()
    try: asyncio.get_running_loop().add_signal_handler(signal.SIGTERM, stop.set)
    except NotImplementedError: pass                   # Windows
    await stop.wait()
    server.close()
    for s in list(hub.sockets): s.close(1012)
    await asyncio.sleep(0.2)


if __name__ == '__main__':
    try: asyncio.run(main())
    except KeyboardInterrupt: sys.exit(0)
