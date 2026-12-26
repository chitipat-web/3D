// Pictures on their way to the screen of an iPhone, without one: does Steps.swift bring
// them there more evenly than showing each as soon as it is done? Run by .github/workflows/ios.yml:
//   swiftc -O -o steps app/ios/ZX6R/Steps.swift app/ios/steps/main.swift && ./steps
import Foundation

struct Dice: RandomNumberGenerator {
    var s: UInt64
    mutating func next() -> UInt64 {
        s = s &+ 0x9E37_79B9_7F4A_7C15
        var z = s
        z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
        z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
        return z ^ (z >> 31)
    }
    // about as long as this, in s; ms: the mean and how far it goes from it
    mutating func about(_ ms: Double, _ off: Double) -> Double {
        let sum = (0 ..< 12).reduce(0.0) { a, _ in a + Double.random(in: 0 ..< 1, using: &self) } - 6
        return max(0.3 * ms, ms + off * sum) / 1000
    }
}
struct Picture { let due, ready, at: Double; let drawable: Int }
struct Case { let name: String; let page, card: Double; let every: Int; var hiccups = 0.02; var hiccup = 6.0 }

// newest: of two that are ready the screen takes the later one; else one after the other
func ride(_ c: Case, waits: Bool, newest: Bool, seed: UInt64) -> (rate: Double, uneven: Double, hold: Int) {
    let unit = 1.0 / 120, seconds = 60.0
    var dice = Dice(s: seed)
    var steps = Steps(unit: unit, quick: c.every == 1)
    var (page, app, card) = (0.0, 0.0, 0.0)
    var asked: [Double] = [], busy: [Double] = [], line: [Picture] = []
    var shown: Picture?
    var (seen, odd, late) = (0, 0, 0.0)
    func beat(_ x: Double) -> Double { (x / unit).rounded(.down) + 1 }
    for k in 0 ..< Int(seconds * 120) {
        let now = Double(k) * unit
        let ready = line.filter { $0.ready <= now && $0.at <= now }
        if let pick = newest ? ready.last : ready.first {
            for p in ready where p.due < pick.due {
                _ = steps.seen(0, for: p.due, now: now)
                odd += 1
            }
            line.removeAll { $0.due <= pick.due }
            shown = pick
            _ = steps.seen(now, for: pick.due, now: now)
            if seen > 0, abs(now - pick.due - late) > unit * 0.6 { odd += 1 }
            late = now - pick.due
            seen += 1
        }
        if k % c.every != 0 { continue }
        asked.removeAll { $0 <= now }
        busy.removeAll { $0 <= now }
        if asked.count > 1 || asked.count + busy.count > 3 { continue }
        let due = now + Double(c.every) * unit
        page = max(now + 0.0004, page) + dice.about(c.page, 0.7) + (Double.random(in: 0 ..< 1, using: &dice) < c.hiccups ? c.hiccup / 1000 : 0)
        asked.append(page + 0.0003)
        // the drawable that is free first
        let free = (0 ..< 3).map { d -> Double in
            if let p = line.first(where: { $0.drawable == d }) { return (beat(max(p.ready, p.at)) + 1) * unit }
            if shown?.drawable == d { return beat(line.map { max($0.ready, $0.at) }.min() ?? now + unit) * unit }
            return 0
        }
        let d = free.indices.min { free[$0] < free[$1] }!
        app = max(max(page + 0.0008, app) + dice.about(1.6, 0.2), free[d])
        card = max(app, card) + dice.about(c.card, 0.4)
        busy.append(card)
        steps.done(card, for: due)
        line.append(Picture(due: due, ready: card + 0.0015, at: (waits ? steps.time(for: due) : nil) ?? 0, drawable: d))
    }
    return (Double(seen) / seconds, 100 * Double(odd) / Double(max(1, seen)), steps.timed ? steps.hold : -1)
}

let cases = [
    Case(name: "120, alone", page: 4.5, card: 3, every: 1), Case(name: "120, a race", page: 6.5, card: 5, every: 1),
    Case(name: "60, alone", page: 4, card: 3, every: 2), Case(name: "60, a race", page: 6.5, card: 6, every: 2),
    Case(name: "60, a slow phone", page: 9, card: 8, every: 2), Case(name: "60, and hiccups", page: 9, card: 8, every: 2, hiccups: 0.05, hiccup: 10),
]
var good = true
for c in cases {
    for newest in [false, true] {
        for seed: UInt64 in [1, 2, 3] {
            let (a, b) = (ride(c, waits: false, newest: newest, seed: seed), ride(c, waits: true, newest: newest, seed: seed))
            let ok = b.uneven < 3 && b.uneven < a.uneven + 0.5 && b.rate > a.rate - 0.5
            if !ok { good = false }
            print(ok ? "ok  " : "BAD ", c.name, newest ? "(newest)" : "(in order)", String(format: "at once %.1f a second, %.1f%% out of step; waiting %d beats %.1f, %.1f%%", a.rate, a.uneven, b.hold, b.rate, b.uneven))
        }
    }
}
// nobody says when they are seen: at once, as before
var blind = Steps(unit: 1.0 / 120, quick: true)
for k in 0 ..< 400 { _ = blind.seen(0, for: Double(k) / 120, now: Double(k) / 120) }
if blind.timed { good = false; print("BAD  it waits, and does not know what for") }
exit(good ? 0 : 1)
