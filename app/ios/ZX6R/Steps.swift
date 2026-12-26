import Foundation

/// When each picture goes to the screen. The page draws it for a certain moment, and how
/// long that takes is never quite the same. Shown as soon as they are done, some would
/// come one beat of the screen after that moment and some two, and what moves would
/// tremble, however many there are in a second. So each waits for the same number of
/// beats: as few as nearly all of them can keep to, found out from how they do.
struct Steps {
    private let unit: Double // s, from one beat of the screen to the next
    private let most: Int
    private(set) var hold: Int // beats after the one it was drawn for
    private(set) var timed = true // or as soon as it is done, where waiting does not help
    // since it was last thought over
    private var since: Double?
    private var all = 0
    private var uneven = 0
    private var lost = 0
    private var behind: [Double] = [] // s, from the moment it was drawn for to when the card was done
    // from one time to the next
    private var last: Double?
    private var before = 0.0
    private var usual: Double? // share out of step, over the last seconds
    private var bad = 0
    private var easy = 0
    private var patience = 8 // s of ease before it waits less
    private var changed = -99.0
    private var trial: (share: Double, hold: Int, timed: Bool)? // how it was before, until it is clear whether this is better
    private var settled = 0.0 // no more trials until then

    private static let spare = 0.003 // s before a beat that a picture has to be ready

    init(unit: Double, quick: Bool) {
        self.unit = unit
        let fine = unit < 0.01 // a screen that shows 120
        hold = fine && quick ? 1 : 0
        most = !fine ? 1 : quick ? 2 : 3 // there are three drawables, and no more
    }

    /// When to show the picture that was drawn for this moment; nil: at once.
    func time(for due: Double) -> Double? {
        timed ? due + Double(hold) * unit - Self.spare : nil
    }

    /// The card was done with it.
    mutating func done(_ at: Double, for due: Double) {
        behind.append(at - due)
    }

    /// It was on the screen at that time, or never (0). True if it was not one step after the last one.
    mutating func seen(_ at: Double, for due: Double, now: Double) -> Bool {
        var odd = at <= 0
        if odd { lost += 1 } else {
            let late = at - due
            if let last { odd = abs(late - last) > unit * 0.6 }
            last = late
        }
        all += 1
        if odd { uneven += 1 }
        guard let since else {
            self.since = now
            return odd
        }
        if now - since >= (trial == nil ? 1 : 4) { think(now) }
        return odd
    }

    private mutating func start(_ now: Double) {
        since = now
        (all, uneven, lost) = (0, 0, 0)
        behind.removeAll(keepingCapacity: true)
    }

    private mutating func change(_ hold: Int, _ timed: Bool, _ now: Double) {
        self.hold = hold
        self.timed = timed
        changed = now
        (bad, easy, before, usual) = (0, 0, 0, nil)
        last = nil // the step to it is our own doing
        start(now)
    }

    private mutating func think(_ now: Double) {
        let share = Double(uneven) / Double(max(1, all))
        let blind = lost == all
        // the beats that all but one in fifty of them need
        var need = hold
        if !behind.isEmpty {
            behind.sort()
            let slow = behind[behind.count - 1 - behind.count / 50] + Self.spare
            need = min(most, max(0, Int((slow / unit).rounded(.up))))
        }
        start(now)
        if blind { // nobody says when they are seen
            trial = nil
            settled = .infinity
            if timed { change(hold, false, now) }
            return
        }
        let long = usual.map { $0 + (share - $0) * 0.15 } ?? share
        usual = long
        let mean = max((share + before) / 2, long)
        before = share
        bad = share > 0.025 ? min(3, bad + 1) : max(0, bad - 1)
        if let was = trial {
            trial = nil
            if share > was.share * 0.8 { // that was not it
                if timed, was.timed, need > hold { // or not enough of it
                    trial = was
                    return change(need, true, now)
                }
                settled = now + 60
                return change(was.hold, was.timed, now)
            }
        }
        if bad >= 2 || (long > 0.02 && now - changed > 8), now > settled {
            if timed, need > hold {
                if now - changed < 10 { patience = min(120, patience * 2) }
                trial = (mean, hold, timed)
                return change(need, true, now)
            }
            if share > 0.1 {
                trial = (mean, hold, timed)
                return change(hold, !timed, now)
            }
        }
        easy = timed && need < hold && share < 0.02 ? easy + 1 : 0
        if easy >= patience { change(hold - 1, true, now) }
    }
}
