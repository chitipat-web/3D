import Foundation
import Network

/// Takes what the page sends, many times a second and in one piece each: a
/// WebSocket that only this phone can reach, and only who knows the word.
final class Link {
    private let word = UUID().uuidString
    private let queue = DispatchQueue(label: "link", qos: .userInteractive)
    private var listener: NWListener?
    private var line: NWConnection?
    private let take: (Data) -> Data? // on the queue above; what comes back is the answer

    init(_ take: @escaping (Data) -> Data?) { self.take = take }
    deinit { stop() }

    /// Where the page finds it, or nothing.
    func start() async -> String? {
        let tcp = NWProtocolTCP.Options()
        tcp.noDelay = true
        let way = NWParameters(tls: nil, tcp: tcp)
        let socket = NWProtocolWebSocket.Options()
        socket.autoReplyPing = true
        socket.maximumMessageSize = 64 << 20
        way.defaultProtocolStack.applicationProtocols.insert(socket, at: 0)
        way.requiredLocalEndpoint = .hostPort(host: "127.0.0.1", port: .any)
        guard let l = try? NWListener(using: way) else { return nil }
        listener = l
        l.newConnectionHandler = { [weak self] c in self?.greet(c) }
        return await withCheckedContinuation { done in
            var said = false
            l.stateUpdateHandler = { state in
                guard !said else { return }
                switch state {
                case .ready:
                    said = true
                    done.resume(returning: "ws://127.0.0.1:\(l.port!.rawValue)/#\(self.word)")
                case .failed, .cancelled:
                    said = true
                    done.resume(returning: nil)
                default: break
                }
            }
            l.start(queue: queue)
        }
    }

    func stop() {
        line?.cancel()
        listener?.cancel()
        (line, listener) = (nil, nil)
    }

    // the first thing said has to be the word
    private func greet(_ c: NWConnection) {
        c.start(queue: queue)
        c.receiveMessage { [weak self] data, _, _, _ in
            guard let self, let data, data == Data(word.utf8), line == nil else { return c.cancel() }
            line = c
            listen(c)
        }
    }

    private func listen(_ c: NWConnection) {
        c.receiveMessage { [weak self] data, _, _, error in
            guard let self, error == nil, let data else { return c.cancel() }
            if let answer = take(data) {
                let how = NWConnection.ContentContext(identifier: "answer", metadata: [NWProtocolWebSocket.Metadata(opcode: .binary)])
                c.send(content: answer, contentContext: how, completion: .idempotent)
            }
            listen(c)
        }
    }
}
