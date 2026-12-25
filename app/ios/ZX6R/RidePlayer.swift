import Metal
import QuartzCore

/// What the page has written down of a race (src/record.js): a store of pieces, and
/// this head that points into it.
struct Ride: Decodable {
    struct Texture: Decodable {
        let kind, w, h, d, levels, at, min, mag: Int
        let format: String
        let made, live: Bool, drawn: Bool
        let wrap: [Int]
        let fine: Double
    }
    struct Corners: Decodable { let size, at: Int; let live: Bool }
    struct Program: Decodable { let name: String; let inputs: [String: [Int]]; let block, start: Int }
    struct Pipe: Decodable {
        let program, mode, side, front, samples: Int
        let attrs: [[Int]] // place, how many numbers, their type, 0…1, stride, per instance, whole
        let blend, depth: [Int]?
        let mask: [Int]
        let push: [Double]?
        let cover, deep, screen: Bool
        let format: String?
    }
    struct Shape: Decodable { let attrs: [[Int]]; let index, type: Int }
    struct Maps: Decodable { let program: Int; let maps: [String: Int] }
    struct Target: Decodable { let color, depth: [Int]?; let screen: Bool; let w, h, samples: Int }
    struct Store: Decodable { let w, h, samples: Int; let format: String }
    struct Web: Decodable { let row, page, game: Double } // ms for a picture in the browser

    let textures: [Texture]
    let buffers: [Corners]
    let programs: [Program]
    let pipes: [Pipe]
    let shapes: [Shape]
    let maps: [Maps]
    let targets: [Target]
    let stores: [Store]
    let frames, tape, size: [Int]
    let hz: Int
    let web: Web
    let shot: [Int]? // one of the pictures as the browser drew it: which, where
    let lack: [String: [String]] // shaders that metal.json has not got
    let odd: [String]
}

/// One of metal.json (tools/metal-shaders.mjs).
struct RideShader: Decodable {
    let inputs: [String: Int]
    let block: Int
    let maps: [String: [Int]] // which halves (1 corners, 2 pixels), number
    let metal: [String]
}

struct RideError: Error, CustomStringConvertible {
    let description: String
    init(_ s: String) { description = s }
}

/// Draws the pictures of a ride one after the other. For one thread at a time.
final class RidePlayer: @unchecked Sendable {
    static let glass = MTLPixelFormat.bgra8Unorm // of the screen
    static let ahead = 3 // pictures under way at the same time

    let ride: Ride
    let device: MTLDevice
    let queue: MTLCommandQueue
    private(set) var notes: [String] = [] // what could not be done

    // what the corners are read from: 0 the values of the shader, 14 nothing at all, 15… by their place
    private static let nothing = 14
    private static let first = 15

    private struct Look {
        let state: MTLRenderPipelineState?
        let depth: MTLDepthStencilState
        let cull: MTLCullMode
        let front: MTLWinding
        let push: (much: Float, slope: Float)
        let mode: MTLPrimitiveType
        let program: Int
    }
    private struct Corner { let slot, live, at: Int } // live: one that changes, or -1
    private struct Shape { let corners: [Corner]; let index: Int; let type: MTLIndexType; let wide: Int }
    private struct Map { let at, halves, texture: Int }
    private struct Target { let color: MTLTexture?; let level, face: Int; let depth: MTLTexture? }
    private struct Block { let now: UnsafeMutableRawPointer; let size, from: Int; var placed = -1 }

    private let file: NSData
    private let tape: UnsafePointer<UInt32>
    private let still: MTLBuffer // corners that never change
    private var textures: [MTLTexture] = []
    private var samplers: [MTLSamplerState] = []
    private var looks: [Look] = []
    private var shapes: [Shape] = []
    private var maps: [[Map]] = []
    private var targets: [Target] = []
    private var blocks: [Block] = [] // the values of each program, as they are now
    private var live: [Block] = [] // corners that change
    private var liveNo: [Int: Int] = [:]
    private var rooms: [MTLBuffer] = [] // for what changes, one for each picture under way
    private var turn = 0
    private let zero: MTLBuffer
    private var paper: MTLTexture? // instead of the screen

    // tell: how far it is
    init(_ url: URL, tell: @escaping (String) -> Void) throws {
        guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue() else { throw RideError("เครื่องนี้ไม่มี Metal") }
        self.device = device
        self.queue = queue
        file = try NSData(contentsOf: url, options: .alwaysMapped)
        let n = file.length
        guard n > 8, memcmp(file.bytes + n - 4, "ZXM1", 4) == 0 else { throw RideError("ไฟล์ที่บันทึกไม่ครบ") }
        let long = Int(file.bytes.loadUnaligned(fromByteOffset: n - 8, as: UInt32.self))
        ride = try JSONDecoder().decode(Ride.self, from: file.subdata(with: NSRange(location: n - 8 - long, length: long)))
        tape = file.bytes.advanced(by: ride.tape[0]).assumingMemoryBound(to: UInt32.self)
        let shaders = try JSONDecoder().decode([String: RideShader].self, from: Data(contentsOf: Bundle.main.resourceURL!.appendingPathComponent("page/metal.json")))
        zero = device.makeBuffer(bytes: [0, 0, 0, 1] as [Float], length: 16)!

        // ---- corners
        tell("กำลังเตรียมชิ้นส่วน…")
        var all = Data(capacity: ride.buffers.reduce(1 << 20) { $0 + $1.size + 16 })
        func put(_ from: UnsafeRawPointer, _ size: Int) -> Int {
            let at = all.count
            all.append(from.assumingMemoryBound(to: UInt8.self), count: size)
            all.append(Data(count: -all.count & 15))
            return at
        }
        var places: [Int] = []
        var said: [String] = []
        var changing: [Block] = []
        var number: [Int: Int] = [:]
        for (i, b) in ride.buffers.enumerated() {
            if b.live {
                number[i] = changing.count
                changing.append(Block(now: .allocate(byteCount: b.size, alignment: 16), size: b.size, from: b.at))
                places.append(-1)
            } else {
                places.append(put(file.bytes + b.at, b.size))
            }
        }
        var anew: [[Int]: Int] = [:]
        var forms: [Shape] = []
        let (raw, buffers) = (file.bytes, ride.buffers) // not all of this object is there yet
        for s in ride.shapes {
            let corners: [Corner] = s.attrs.map { a in
                let (place, b, offset) = (a[0], a[1], a[6])
                let how = Self.form(a[2], a[3], a[4], a[5], a[8])
                if let n = number[b] {
                    if how.anew { said.append("ตำแหน่งที่เปลี่ยนได้มีรูปแบบที่ Metal ไม่รับ") }
                    return Corner(slot: Self.first + place, live: n, at: offset)
                }
                guard how.anew else { return Corner(slot: Self.first + place, live: -1, at: places[b] + offset) }
                let key = [b, a[2], a[3], a[4], a[5], offset]
                if anew[key] == nil {
                    let new = Self.floats(raw + buffers[b].at + offset, buffers[b].size - offset, a[2], a[3], a[4], a[5])
                    anew[key] = new.withUnsafeBytes { put($0.baseAddress!, $0.count) }
                }
                return Corner(slot: Self.first + place, live: -1, at: anew[key]!)
            }
            if s.index >= 0, s.type != 0x1403, s.type != 0x1405 { said.append("ลำดับมุมชนิด \(s.type)") }
            let wide = s.type == 0x1405 ? 4 : 2
            forms.append(Shape(corners: corners, index: s.index < 0 ? -1 : places[s.index], type: wide == 4 ? .uint32 : .uint16, wide: wide))
        }
        guard let still = all.withUnsafeBytes({ device.makeBuffer(bytes: $0.baseAddress!, length: max(16, $0.count)) }) else { throw RideError("หน่วยความจำไม่พอ") }
        self.still = still
        (live, liveNo, shapes, notes) = (changing, number, forms, said)
        all = Data()
        for p in ride.programs { blocks.append(Block(now: .allocate(byteCount: max(16, p.block), alignment: 16), size: p.block, from: p.start)) }

        try pictures(tell)
        let (lasting, room) = once()
        try stores(lasting)
        for _ in 0 ..< Self.ahead { rooms.append(device.makeBuffer(length: room + 65536)!) }
        try compile(shaders, tell)
        for m in ride.maps {
            let known = shaders[ride.programs[m.program].name]
            maps.append((known?.maps ?? [:]).compactMap { name, where_ in
                guard let t = m.maps[name], t >= 0 else {
                    notes.append("ไม่มีภาพ \(name)")
                    return nil
                }
                return Map(at: where_[1], halves: where_[0], texture: t)
            })
        }
        notes = Array(Set(notes)).sorted()
    }

    deinit { for b in blocks + live { b.now.deallocate() } }

    // ---- pictures
    private static let formats: [String: (MTLPixelFormat, Int)] = [
        "rgba8": (.rgba8Unorm, 4), "srgb8": (.rgba8Unorm_srgb, 4), "rgba16f": (.rgba16Float, 8), "rgba32f": (.rgba32Float, 16), "r8": (.r8Unorm, 1), "rg8": (.rg8Unorm, 2),
    ]

    private func pictures(_ tell: (String) -> Void) throws {
        var known: [[Int]: MTLSamplerState] = [:]
        var commands = queue.makeCommandBuffer()!
        var blit = commands.makeBlitCommandEncoder()!
        var waiting = 0
        for (i, t) in ride.textures.enumerated() {
            guard let (format, wide) = Self.formats[t.format] else { throw RideError("ภาพแบบ \(t.format)") }
            let d = MTLTextureDescriptor()
            d.textureType = t.kind == 0x8513 ? .typeCube : t.kind == 0x806F ? .type3D : t.kind == 0x8C1A ? .type2DArray : .type2D
            d.pixelFormat = format
            d.width = t.w
            d.height = t.h
            if t.kind == 0x806F { d.depth = t.d } else if t.kind == 0x8C1A { d.arrayLength = t.d }
            d.mipmapLevelCount = t.levels
            d.usage = t.drawn ? [.shaderRead, .renderTarget] : .shaderRead
            d.storageMode = .private
            guard let made = device.makeTexture(descriptor: d) else { throw RideError("หน่วยความจำไม่พอ") }
            textures.append(made)
            samplers.append(sampler(t, &known))
            guard t.at >= 0 else { continue }
            var at = t.at
            for level in 0 ..< (t.made ? 1 : t.levels) {
                let (w, h) = (max(1, t.w >> level), max(1, t.h >> level))
                let d = t.kind == 0x806F ? max(1, t.d >> level) : t.d
                let size = w * h * wide
                for layer in 0 ..< d {
                    try autoreleasepool {
                        guard let b = device.makeBuffer(bytes: file.bytes + at, length: size) else { throw RideError("หน่วยความจำไม่พอ") }
                        let deep = t.kind == 0x806F
                        blit.copy(from: b, sourceOffset: 0, sourceBytesPerRow: w * wide, sourceBytesPerImage: size, sourceSize: MTLSize(width: w, height: h, depth: 1),
                                  to: made, destinationSlice: deep ? 0 : layer, destinationLevel: level, destinationOrigin: MTLOrigin(x: 0, y: 0, z: deep ? layer : 0))
                    }
                    at += size
                    waiting += size
                }
            }
            if t.made, t.levels > 1 { blit.generateMipmaps(for: made) }
            if waiting > 40 << 20 || i == ride.textures.count - 1 {
                blit.endEncoding()
                commands.commit()
                commands.waitUntilCompleted()
                if let e = commands.error { throw e }
                commands = queue.makeCommandBuffer()!
                blit = commands.makeBlitCommandEncoder()!
                waiting = 0
                tell("กำลังเตรียมพื้นผิว \((i + 1) * 100 / ride.textures.count)%")
            }
        }
        blit.endEncoding()
        commands.commit()
    }

    private func sampler(_ t: Ride.Texture, _ known: inout [[Int]: MTLSamplerState]) -> MTLSamplerState {
        let key = t.wrap + [t.min, t.mag, Int(t.fine)]
        if let s = known[key] { return s }
        let wrap = { (w: Int) -> MTLSamplerAddressMode in w == 0x2901 ? .repeat : w == 0x8370 ? .mirrorRepeat : .clampToEdge }
        let d = MTLSamplerDescriptor()
        d.sAddressMode = wrap(t.wrap[0])
        d.tAddressMode = wrap(t.wrap[1])
        d.rAddressMode = wrap(t.wrap[2])
        d.magFilter = t.mag == 0x2600 ? .nearest : .linear
        d.minFilter = [0x2600, 0x2700, 0x2702].contains(t.min) ? .nearest : .linear
        d.mipFilter = t.min < 0x2700 ? .notMipmapped : t.min < 0x2702 ? .nearest : .linear
        d.maxAnisotropy = max(1, min(16, Int(t.fine)))
        let s = device.makeSamplerState(descriptor: d)!
        known[key] = s
        return s
    }

    // ---- where it draws to
    // kept: which stores have to last longer than one pass
    private func stores(_ kept: Set<Int>) throws {
        let made: [MTLTexture] = try ride.stores.enumerated().map { i, s in
            let deep = s.format.hasPrefix("depth")
            let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: deep ? .depth32Float : Self.formats[s.format]?.0 ?? .rgba8Unorm, width: s.w, height: s.h, mipmapped: false)
            if s.samples > 1 {
                d.textureType = .type2DMultisample
                d.sampleCount = s.samples
            }
            d.usage = .renderTarget
            #if targetEnvironment(simulator)
            d.storageMode = .private
            #else
            d.storageMode = kept.contains(i) ? .private : .memoryless
            #endif
            guard let t = device.makeTexture(descriptor: d) else { throw RideError("หน่วยความจำไม่พอ") }
            return t
        }
        for t in ride.targets {
            if let d = t.depth, d[0] == 1 { notes.append("ภาพความลึก") }
            targets.append(Target(
                color: t.color.map { $0[0] == 1 ? textures[$0[1]] : made[$0[1]] },
                level: t.color?[2] ?? 0, face: t.color?[3] ?? 0,
                depth: t.depth.flatMap { $0[0] == 0 ? made[$0[1]] : nil }
            ))
        }
    }

    // ---- the tape: a word that says what, then so many more
    private static let long = [0, 11, 4, 4, 1, 1, 1, 3, 3, 3, 6, 1]

    // once through all of it: which stores are needed for longer than a pass, and
    // how much room a picture takes for what changes
    private func once() -> (Set<Int>, Int) {
        var kept = Set<Int>()
        var most = 0
        var room = ride.textures.reduce(0) { $0 + ($1.live ? Self.even($1.w * $1.h * 16) : 0) } // to begin with
        var (program, shape) = (0, 0)
        var fresh = Set<Int>() // written down in this picture: programs, and from 100000 corners
        var at = 0
        while at < ride.tape[1] {
            let what = Int(tape[at])
            at += 1
            switch what {
            case 0:
                most = max(most, room)
                room = 0
                fresh.removeAll(keepingCapacity: true)
            case 1:
                let t = ride.targets[Int(tape[at])]
                if let c = t.color, c[0] == 0, tape[at + 1] == 0 || tape[at + 2] == 1 || tape[at + 2] == 3 { kept.insert(c[1]) }
                if let d = t.depth, d[0] == 0, tape[at + 4] == 0 || tape[at + 5] == 1 { kept.insert(d[1]) }
            case 4: program = ride.pipes[Int(tape[at])].program
            case 5: shape = Int(tape[at])
            case 7:
                fresh.remove(Int(tape[at]))
                at += Int(tape[at + 2])
            case 8:
                if fresh.insert(program).inserted { room += Self.even(blocks[program].size) }
                for c in shapes[shape].corners where c.live >= 0 && fresh.insert(100000 + c.live).inserted { room += Self.even(live[c.live].size) }
            case 9:
                if let n = liveNo[Int(tape[at])] { fresh.remove(100000 + n) }
                at += Int(tape[at + 2])
            case 10:
                room += Self.even(Int(tape[at + 5]) * 4)
                at += Int(tape[at + 5])
            default: break
            }
            at += Self.long[what]
        }
        return (kept, most)
    }

    private static func even(_ n: Int) -> Int { (n + 255) & ~255 }

    // ---- shaders, and what goes with them
    private func compile(_ known: [String: RideShader], _ tell: @escaping (String) -> Void) throws {
        // each once; for the screen another time the right way up: everything else
        // lies upside down, as WebGL has it
        struct Key: Hashable { let name: String; let screen: Bool }
        let ride = self.ride
        let keys = Array(Set(ride.pipes.map { Key(name: ride.programs[$0.program].name, screen: $0.screen) }))
        var made: [Key: [MTLFunction]] = [:]
        let lock = NSLock()
        var done = 0
        var bad: [String] = []
        let device = self.device
        DispatchQueue.concurrentPerform(iterations: keys.count) { i in
            autoreleasepool {
                let key = keys[i]
                var both: [MTLFunction] = []
                var why: String?
                if let s = known[key.name] {
                    let how = MTLCompileOptions()
                    how.languageVersion = .version2_3
                    for (half, text) in s.metal.enumerated() {
                        let own = half == 0 && key.screen ? text.replacingOccurrences(of: "out.gl_Position.y = -(out.gl_Position.y);", with: "") : text
                        do {
                            if let f = try device.makeLibrary(source: own, options: how).makeFunction(name: "main0") { both.append(f) }
                        } catch { why = "\(key.name): \(error)" }
                    }
                } else { why = "ไม่มีเชดเดอร์ \(key.name)" }
                lock.lock()
                if both.count == 2 { made[key] = both } else { bad.append(String((why ?? key.name).prefix(400))) }
                done += 1
                tell("กำลังเตรียมเชดเดอร์ \(done * 90 / keys.count)%")
                lock.unlock()
            }
        }
        var states = [MTLRenderPipelineState?](repeating: nil, count: ride.pipes.count)
        states.withUnsafeMutableBufferPointer { list in
            DispatchQueue.concurrentPerform(iterations: ride.pipes.count) { i in
                autoreleasepool {
                    let p = ride.pipes[i]
                    let program = ride.programs[p.program]
                    lock.lock()
                    let both = made[Key(name: program.name, screen: p.screen)]
                    lock.unlock()
                    guard let both, let known = known[program.name] else { return }
                    do {
                        let state = try device.makeRenderPipelineState(descriptor: Self.describe(p, program, known, both))
                        list[i] = state
                    } catch {
                        lock.lock()
                        bad.append(String("\(program.name): \(error)".prefix(400)))
                        lock.unlock()
                    }
                }
            }
        }
        notes += bad
        tell("กำลังเตรียมเชดเดอร์ 100%")
        var depths: [[Int]: MTLDepthStencilState] = [:]
        for (i, p) in ride.pipes.enumerated() {
            let key = p.deep ? p.depth ?? [0x207, 0] : [0x207, 0]
            if depths[key] == nil {
                let d = MTLDepthStencilDescriptor()
                d.depthCompareFunction = MTLCompareFunction(rawValue: UInt(key[0] - 0x200)) ?? .always // both count them alike
                d.isDepthWriteEnabled = key[1] == 1
                depths[key] = device.makeDepthStencilState(descriptor: d)!
            }
            let modes: [Int: MTLPrimitiveType] = [0: .point, 1: .line, 3: .lineStrip, 4: .triangle, 5: .triangleStrip]
            if modes[p.mode] == nil { notes.append("รูปแบบการวาด \(p.mode)") }
            // upside down, what ran one way round runs the other
            let left = (p.front == 0x901) != !p.screen
            looks.append(Look(state: states[i], depth: depths[key]!, cull: p.side == 0 ? .none : p.side == 0x404 ? .front : .back, front: left ? .counterClockwise : .clockwise,
                              push: (Float(p.push?[1] ?? 0), Float(p.push?[0] ?? 0)), mode: modes[p.mode] ?? .triangle, program: p.program))
        }
    }

    private static func describe(_ p: Ride.Pipe, _ program: Ride.Program, _ known: RideShader, _ both: [MTLFunction]) -> MTLRenderPipelineDescriptor {
        let d = MTLRenderPipelineDescriptor()
        d.vertexFunction = both[0]
        d.fragmentFunction = both[1]
        d.rasterSampleCount = max(1, p.samples)
        d.isAlphaToCoverageEnabled = p.cover && p.samples > 1
        d.depthAttachmentPixelFormat = p.deep ? .depth32Float : .invalid
        let c = d.colorAttachments[0]!
        c.pixelFormat = p.screen ? glass : p.format.flatMap { formats[$0]?.0 } ?? .invalid
        c.writeMask = []
        for (on, one) in zip(p.mask, [MTLColorWriteMask.red, .green, .blue, .alpha]) where on == 1 { c.writeMask.insert(one) }
        if let b = p.blend {
            c.isBlendingEnabled = true
            c.rgbBlendOperation = operation(b[0])
            c.alphaBlendOperation = operation(b[1])
            c.sourceRGBBlendFactor = factor(b[2])
            c.destinationRGBBlendFactor = factor(b[3])
            c.sourceAlphaBlendFactor = factor(b[4])
            c.destinationAlphaBlendFactor = factor(b[5])
        }
        let v = MTLVertexDescriptor()
        for (name, number) in known.inputs {
            let place = program.inputs[name] ?? [-100, name == "instanceMatrix" ? 4 : 1]
            for i in 0 ..< place[1] {
                let a = v.attributes[number + i]!
                a.offset = 0
                guard let own = p.attrs.first(where: { $0[0] == place[0] + i }) else { // always 0, 0, 0, 1
                    a.format = .float4
                    a.bufferIndex = nothing
                    let l = v.layouts[nothing]!
                    l.stride = 16
                    l.stepFunction = .constant
                    l.stepRate = 0
                    continue
                }
                let how = form(own[1], own[2], own[3], own[4], own[6])
                a.format = how.format
                a.bufferIndex = first + own[0]
                let l = v.layouts[first + own[0]]!
                l.stride = how.stride
                l.stepFunction = own[5] > 0 ? .perInstance : .perVertex
                l.stepRate = max(1, own[5])
            }
        }
        d.vertexDescriptor = v
        return d
    }

    private static func operation(_ n: Int) -> MTLBlendOperation {
        switch n {
        case 0x800A: return .subtract
        case 0x800B: return .reverseSubtract
        case 0x8007: return .min
        case 0x8008: return .max
        default: return .add
        }
    }

    private static func factor(_ n: Int) -> MTLBlendFactor {
        switch n {
        case 0: return .zero
        case 0x300: return .sourceColor
        case 0x301: return .oneMinusSourceColor
        case 0x302: return .sourceAlpha
        case 0x303: return .oneMinusSourceAlpha
        case 0x304: return .destinationAlpha
        case 0x305: return .oneMinusDestinationAlpha
        case 0x306: return .destinationColor
        case 0x307: return .oneMinusDestinationColor
        case 0x308: return .sourceAlphaSaturated
        default: return .one
        }
    }

    // How Metal reads the numbers of a corner. anew: it cannot, they are written
    // out as plain ones first.
    private static func form(_ size: Int, _ type: Int, _ norm: Int, _ stride: Int, _ whole: Int) -> (format: MTLVertexFormat, stride: Int, anew: Bool) {
        let plain: [MTLVertexFormat] = [.float, .float2, .float3, .float4]
        let small: [Int: ([MTLVertexFormat], Int)] = [
            0x1400: ([.charNormalized, .char2Normalized, .char3Normalized, .char4Normalized], 1),
            0x1401: ([.ucharNormalized, .uchar2Normalized, .uchar3Normalized, .uchar4Normalized], 1),
            0x1402: ([.shortNormalized, .short2Normalized, .short3Normalized, .short4Normalized], 2),
            0x1403: ([.ushortNormalized, .ushort2Normalized, .ushort3Normalized, .ushort4Normalized], 2),
        ]
        if type == 0x1406 { return (plain[size - 1], stride == 0 ? size * 4 : stride, false) }
        if norm == 1, whole == 0, let (list, wide) = small[type] {
            let own = stride == 0 ? size * wide : stride
            if own % 4 == 0 { return (list[size - 1], own, false) }
        }
        return (plain[size - 1], size * 4, true)
    }

    private static func floats(_ from: UnsafeRawPointer, _ length: Int, _ size: Int, _ type: Int, _ norm: Int, _ stride: Int) -> [Float] {
        let wide = type < 0x1402 ? 1 : type < 0x1404 ? 2 : 4
        let own = stride == 0 ? size * wide : stride
        let n = length < size * wide ? 0 : (length - size * wide) / own + 1
        var out = [Float](repeating: 0, count: max(1, n * size))
        for i in 0 ..< n {
            for k in 0 ..< size {
                let p = from + i * own + k * wide
                switch type {
                case 0x1400: out[i * size + k] = norm == 1 ? max(-1, Float(p.loadUnaligned(as: Int8.self)) / 127) : Float(p.loadUnaligned(as: Int8.self))
                case 0x1401: out[i * size + k] = norm == 1 ? Float(p.loadUnaligned(as: UInt8.self)) / 255 : Float(p.loadUnaligned(as: UInt8.self))
                case 0x1402: out[i * size + k] = norm == 1 ? max(-1, Float(p.loadUnaligned(as: Int16.self)) / 32767) : Float(p.loadUnaligned(as: Int16.self))
                case 0x1403: out[i * size + k] = norm == 1 ? Float(p.loadUnaligned(as: UInt16.self)) / 65535 : Float(p.loadUnaligned(as: UInt16.self))
                case 0x1404: out[i * size + k] = Float(p.loadUnaligned(as: Int32.self))
                default: out[i * size + k] = Float(p.loadUnaligned(as: UInt32.self))
                }
            }
        }
        return out
    }

    // ---- drawing
    /// Picture k, right after the one before it: 0, 1, 2 … and from the beginning again.
    func draw(_ k: Int, on screen: MTLTexture, with commands: MTLCommandBuffer) {
        turn = (turn + 1) % Self.ahead
        let room = rooms[turn]
        let floor = room.contents()
        var used = 0
        var blit: MTLBlitCommandEncoder?
        for i in blocks.indices { blocks[i].placed = -1 }
        for i in live.indices { live[i].placed = -1 }

        func paint(_ t: Int, _ x: Int, _ y: Int, _ w: Int, _ h: Int, _ from: UnsafeRawPointer, _ size: Int) {
            if blit == nil { blit = commands.makeBlitCommandEncoder() }
            memcpy(floor + used, from, size)
            blit?.copy(from: room, sourceOffset: used, sourceBytesPerRow: size / h, sourceBytesPerImage: size, sourceSize: MTLSize(width: w, height: h, depth: 1),
                       to: textures[t], destinationSlice: 0, destinationLevel: 0, destinationOrigin: MTLOrigin(x: x, y: y, z: 0))
            used += Self.even(size)
        }
        if k == 0 { // all as it was in the beginning
            for b in blocks where b.size > 0 { memcpy(b.now, file.bytes + b.from, b.size) }
            for b in live { memcpy(b.now, file.bytes + b.from, b.size) }
            for (i, t) in ride.textures.enumerated() where t.live && t.at >= 0 { paint(i, 0, 0, t.w, t.h, file.bytes + t.at, t.w * t.h * Self.formats[t.format]!.1) }
        }

        var encoder: MTLRenderCommandEncoder?
        var (wide, high) = (0, 0)
        var look = 0
        var shape = 0
        var laid = -1 // the shape whose corners are bound
        var values = -1 // where the bound values are; -1: none yet
        var state = -1
        var held = [Int32](repeating: 0, count: 32) // 1: this place reads from "still", 2: from the room
        var seen = [Int32](repeating: -1, count: 64) // which picture is where: 0… for corners, 32… for pixels
        var empty = false // nothing of it would be seen

        func pass(_ at: Int) {
            encoder?.endEncoding()
            blit?.endEncoding()
            blit = nil
            let t = targets[Int(tape[at])]
            let d = MTLRenderPassDescriptor()
            let c = d.colorAttachments[0]!
            c.texture = t.color ?? screen
            c.level = t.level
            c.slice = t.face
            c.loadAction = tape[at + 1] == 0 ? .load : tape[at + 1] == 1 ? .clear : .dontCare
            let f = { Double(Float(bitPattern: self.tape[at + $0])) }
            c.clearColor = MTLClearColor(red: f(6), green: f(7), blue: f(8), alpha: f(9))
            c.storeAction = [.dontCare, .store, .multisampleResolve, .storeAndMultisampleResolve][Int(tape[at + 2])]
            if tape[at + 3] != .max {
                let to = targets[Int(tape[at + 3])]
                c.resolveTexture = to.color
                c.resolveLevel = to.level
                c.resolveSlice = to.face
            }
            if let depth = t.depth {
                d.depthAttachment.texture = depth
                d.depthAttachment.loadAction = tape[at + 4] == 0 ? .load : tape[at + 4] == 1 ? .clear : .dontCare
                d.depthAttachment.storeAction = tape[at + 5] == 1 ? .store : .dontCare
                d.depthAttachment.clearDepth = f(10)
            }
            encoder = commands.makeRenderCommandEncoder(descriptor: d)
            encoder?.setVertexBuffer(zero, offset: 0, index: Self.nothing)
            let size = ride.targets[Int(tape[at])]
            (wide, high) = (size.w, size.h)
            (laid, values, state) = (-1, -1, -1)
            for i in 0 ..< 32 { held[i] = 0 }
            for i in 0 ..< 64 { seen[i] = -1 }
        }

        var at = k == 0 ? 0 : ride.frames[k - 1]
        let end = ride.frames[k]
        while at < end {
            let what = Int(tape[at])
            at += 1
            switch what {
            case 1:
                pass(at)
            case 2:
                encoder?.setViewport(MTLViewport(originX: Double(Int32(bitPattern: tape[at])), originY: Double(Int32(bitPattern: tape[at + 1])), width: Double(tape[at + 2]), height: Double(tape[at + 3]), znear: 0, zfar: 1))
            case 3:
                let (x, y) = (Int(Int32(bitPattern: tape[at])), Int(Int32(bitPattern: tape[at + 1])))
                let (x0, y0) = (min(max(0, x), wide), min(max(0, y), high))
                let (x1, y1) = (min(max(x0, x + Int(tape[at + 2])), wide), min(max(y0, y + Int(tape[at + 3])), high))
                empty = x1 <= x0 || y1 <= y0
                if !empty { encoder?.setScissorRect(MTLScissorRect(x: x0, y: y0, width: x1 - x0, height: y1 - y0)) }
            case 4:
                look = Int(tape[at])
            case 5:
                shape = Int(tape[at])
            case 6:
                guard let encoder else { break }
                for m in maps[Int(tape[at])] {
                    let t = Int32(m.texture)
                    if m.halves & 1 != 0, seen[m.at] != t {
                        seen[m.at] = t
                        encoder.setVertexTexture(textures[m.texture], index: m.at)
                        encoder.setVertexSamplerState(samplers[m.texture], index: m.at)
                    }
                    if m.halves & 2 != 0, seen[32 + m.at] != t {
                        seen[32 + m.at] = t
                        encoder.setFragmentTexture(textures[m.texture], index: m.at)
                        encoder.setFragmentSamplerState(samplers[m.texture], index: m.at)
                    }
                }
            case 7:
                let p = Int(tape[at])
                let n = Int(tape[at + 2])
                memcpy(blocks[p].now + Int(tape[at + 1]) * 4, tape + at + 3, n * 4)
                blocks[p].placed = -1
                at += n
            case 8:
                guard let encoder, !empty, let ready = looks[look].state else { break }
                if state != look {
                    let l = looks[look]
                    encoder.setRenderPipelineState(ready)
                    encoder.setDepthStencilState(l.depth)
                    encoder.setCullMode(l.cull)
                    encoder.setFrontFacing(l.front)
                    encoder.setDepthBias(l.push.much, slopeScale: l.push.slope, clamp: 0)
                    state = look
                }
                let p = looks[look].program
                if blocks[p].placed < 0, blocks[p].size > 0 {
                    memcpy(floor + used, blocks[p].now, blocks[p].size)
                    blocks[p].placed = used
                    used += Self.even(blocks[p].size)
                }
                if values != blocks[p].placed, blocks[p].placed >= 0 {
                    if values < 0 {
                        encoder.setVertexBuffer(room, offset: blocks[p].placed, index: 0)
                        encoder.setFragmentBuffer(room, offset: blocks[p].placed, index: 0)
                    } else {
                        encoder.setVertexBufferOffset(blocks[p].placed, index: 0)
                        encoder.setFragmentBufferOffset(blocks[p].placed, index: 0)
                    }
                    values = blocks[p].placed
                }
                if laid != shape {
                    for c in shapes[shape].corners {
                        if c.live < 0 {
                            if held[c.slot] == 1 { encoder.setVertexBufferOffset(c.at, index: c.slot) } else { encoder.setVertexBuffer(still, offset: c.at, index: c.slot) }
                            held[c.slot] = 1
                        } else {
                            if live[c.live].placed < 0 {
                                memcpy(floor + used, live[c.live].now, live[c.live].size)
                                live[c.live].placed = used
                                used += Self.even(live[c.live].size)
                            }
                            encoder.setVertexBuffer(room, offset: live[c.live].placed + c.at, index: c.slot)
                            held[c.slot] = 2
                        }
                    }
                    laid = shape
                }
                let (n, from, times) = (Int(tape[at]), Int(tape[at + 1]), Int(tape[at + 2]))
                if shapes[shape].index >= 0 {
                    encoder.drawIndexedPrimitives(type: looks[look].mode, indexCount: n, indexType: shapes[shape].type, indexBuffer: still, indexBufferOffset: shapes[shape].index + from * shapes[shape].wide, instanceCount: times)
                } else {
                    encoder.drawPrimitives(type: looks[look].mode, vertexStart: from, vertexCount: n, instanceCount: times)
                }
            case 9:
                let n = Int(tape[at + 2])
                if let b = liveNo[Int(tape[at])] {
                    let from = Int(tape[at + 1])
                    memcpy(live[b].now + from, tape + at + 3, min(n * 4, live[b].size - from))
                    live[b].placed = -1
                    laid = -1
                }
                at += n
            case 10:
                let n = Int(tape[at + 5])
                encoder?.endEncoding()
                encoder = nil
                paint(Int(tape[at]), Int(tape[at + 1]), Int(tape[at + 2]), Int(tape[at + 3]), Int(tape[at + 4]), tape + at + 6, n * 4)
                at += n
            case 11:
                encoder?.endEncoding()
                encoder = nil
                if blit == nil { blit = commands.makeBlitCommandEncoder() }
                blit?.generateMipmaps(for: textures[Int(tape[at])])
            default: break
            }
            at += Self.long[what]
        }
        encoder?.endEncoding()
        blit?.endEncoding()
    }

    // ---- without a screen
    private func page() -> MTLTexture? {
        if paper == nil {
            let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: Self.glass, width: ride.size[0], height: ride.size[1], mipmapped: false)
            d.usage = .renderTarget
            d.storageMode = .private
            paper = device.makeTexture(descriptor: d)
        }
        return paper
    }

    struct Pace { var row = 0.0, own = 0.0, card = 0.0; var pictures = 0 } // ms for a picture: all in all, the app's own work, the graphics card

    /// As quickly as it goes: one picture after the other, none of them seen.
    func race(most: Int, seconds: Double) -> Pace {
        guard let page = page() else { return Pace() }
        let under = DispatchSemaphore(value: Self.ahead)
        let sums = Sums()
        var pace = Pace()
        let start = CACurrentMediaTime()
        while pace.pictures < most, CACurrentMediaTime() - start < seconds {
            autoreleasepool {
                under.wait()
                let t = CACurrentMediaTime()
                guard let commands = queue.makeCommandBuffer() else {
                    under.signal()
                    return
                }
                draw(pace.pictures % ride.frames.count, on: page, with: commands)
                commands.addCompletedHandler { c in
                    sums.add(c.gpuEndTime - c.gpuStartTime)
                    under.signal()
                }
                commands.commit()
                pace.own += CACurrentMediaTime() - t
                pace.pictures += 1
            }
        }
        for _ in 0 ..< Self.ahead { under.wait() }
        let n = Double(max(1, pace.pictures))
        pace.row = (CACurrentMediaTime() - start) * 1000 / n
        for _ in 0 ..< Self.ahead { under.signal() }
        pace.own *= 1000 / n
        pace.card = sums.all * 1000 / n
        return pace
    }

    /// How much of the kept picture looks the same here, 0–1.
    func compare() -> Double? {
        guard let shot = ride.shot, let page = page() else { return nil }
        let (w, h) = (ride.size[0], ride.size[1])
        let row = Self.even(w * 4)
        guard let own = device.makeBuffer(length: row * h, options: .storageModeShared) else { return nil }
        for k in 0 ... shot[0] {
            let last: MTLCommandBuffer? = autoreleasepool {
                guard let commands = queue.makeCommandBuffer() else { return nil }
                draw(k, on: page, with: commands)
                if k == shot[0], let blit = commands.makeBlitCommandEncoder() {
                    blit.copy(from: page, sourceSlice: 0, sourceLevel: 0, sourceOrigin: MTLOrigin(x: 0, y: 0, z: 0), sourceSize: MTLSize(width: w, height: h, depth: 1),
                              to: own, destinationOffset: 0, destinationBytesPerRow: row, destinationBytesPerImage: row * h)
                    blit.endEncoding()
                }
                commands.commit()
                return commands
            }
            // the room of the third one before this has to be free
            last?.waitUntilCompleted()
            if let e = last?.error { notes.append("\(e)") }
        }
        let a = own.contents().assumingMemoryBound(to: UInt8.self) // blue first, from the top
        let b = (file.bytes + shot[1]).assumingMemoryBound(to: UInt8.self) // red first, from the bottom
        var same = 0
        for y in 0 ..< h {
            let (p, q) = (a + y * row, b + (h - 1 - y) * w * 4)
            for x in 0 ..< w {
                let i = x * 4
                if abs(Int(p[i]) - Int(q[i + 2])) <= 8, abs(Int(p[i + 1]) - Int(q[i + 1])) <= 8, abs(Int(p[i + 2]) - Int(q[i])) <= 8 { same += 1 }
            }
        }
        #if DEBUG
        kept = Data(bytes: own.contents(), count: row * h)
        #endif
        return Double(same) / Double(w * h)
    }
    #if DEBUG
    private(set) var kept: Data? // that picture as it came out here
    #endif

    private final class Sums: @unchecked Sendable {
        private let lock = NSLock()
        private var sum = 0.0
        func add(_ x: Double) {
            lock.lock()
            sum += x
            lock.unlock()
        }
        var all: Double {
            lock.lock()
            defer { lock.unlock() }
            return sum
        }
    }
}
