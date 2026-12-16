/**
 * Deterministic TCP lifecycle model used by the TCP session sandbox.
 *
 * Sequence and acknowledgement arithmetic follows RFC 9293 rules for the
 * modelled path: SYN, FIN and payload bytes consume sequence space, pure ACKs
 * do not. The connection is illustrative; nothing is sent on a network.
 */

export type TcpEndpoint = 'client' | 'server';

export type TcpConnectionState =
  | 'CLOSED'
  | 'LISTEN'
  | 'SYN_SENT'
  | 'SYN_RECEIVED'
  | 'ESTABLISHED'
  | 'FIN_WAIT_1'
  | 'FIN_WAIT_2'
  | 'CLOSE_WAIT'
  | 'LAST_ACK'
  | 'TIME_WAIT';

export type TcpCondition = 'clean' | 'drop-syn-ack' | 'drop-data';

export type TcpSessionPhase = 'Connection setup' | 'Loss recovery' | 'Data transfer' | 'Teardown';

export interface TcpSessionEvent {
  id: string;
  kind: 'segment' | 'notice';
  phase: TcpSessionPhase;
  from: TcpEndpoint | null;
  to: TcpEndpoint | null;
  flags: string | null;
  seq: number | null;
  ack: number | null;
  length: number;
  lost: boolean;
  retransmission: boolean;
  title: string;
  note: string;
  clientState: TcpConnectionState;
  serverState: TcpConnectionState;
  payloadPreview?: string;
}

export interface TcpSession {
  events: TcpSessionEvent[];
  clientIsn: number;
  serverIsn: number;
  payload: string;
  payloadLength: number;
  condition: TcpCondition;
}

function truncatePreview(payload: string, maxLength = 96): string {
  return payload.length > maxLength ? `${payload.slice(0, maxLength)}…` : payload;
}

export function buildTcpSession(
  clientIsn: number,
  serverIsn: number,
  payload: string,
  condition: TcpCondition,
): TcpSession {
  const payloadBytes = new TextEncoder().encode(payload).byteLength;
  const events: TcpSessionEvent[] = [];
  let clientState: TcpConnectionState = 'CLOSED';
  let serverState: TcpConnectionState = 'LISTEN';

  const pushSegment = (
    event: Omit<
      TcpSessionEvent,
      'id' | 'kind' | 'clientState' | 'serverState'
    > & { clientState?: TcpConnectionState; serverState?: TcpConnectionState },
  ) => {
    if (event.clientState) clientState = event.clientState;
    if (event.serverState) serverState = event.serverState;
    events.push({
      ...event,
      kind: 'segment',
      id: `tcp-event-${events.length + 1}`,
      clientState,
      serverState,
    });
  };

  const pushNotice = (
    phase: TcpSessionPhase,
    title: string,
    note: string,
    nextClientState: TcpConnectionState,
    nextServerState: TcpConnectionState,
  ) => {
    clientState = nextClientState;
    serverState = nextServerState;
    events.push({
      id: `tcp-event-${events.length + 1}`,
      kind: 'notice',
      phase,
      from: null,
      to: null,
      flags: null,
      seq: null,
      ack: null,
      length: 0,
      lost: false,
      retransmission: false,
      title,
      note,
      clientState,
      serverState,
    });
  };

  // Connection setup ---------------------------------------------------------
  pushSegment({
    phase: 'Connection setup',
    from: 'client',
    to: 'server',
    flags: 'SYN',
    seq: clientIsn,
    ack: null,
    length: 0,
    lost: false,
    retransmission: false,
    title: 'SYN',
    note: `Client picks an initial sequence number (${clientIsn}) and asks to open the connection. SYN consumes one sequence number.`,
    clientState: 'SYN_SENT',
  });

  if (condition === 'drop-syn-ack') {
    pushSegment({
      phase: 'Loss recovery',
      from: 'server',
      to: 'client',
      flags: 'SYN, ACK',
      seq: serverIsn,
      ack: clientIsn + 1,
      length: 0,
      lost: true,
      retransmission: false,
      title: 'SYN-ACK dropped in transit',
      note: `Server acknowledges ${clientIsn + 1} with its own ISN (${serverIsn}), but this segment is simulated as lost before reaching the client.`,
      serverState: 'SYN_RECEIVED',
    });

    pushSegment({
      phase: 'Loss recovery',
      from: 'client',
      to: 'server',
      flags: 'SYN',
      seq: clientIsn,
      ack: null,
      length: 0,
      lost: false,
      retransmission: true,
      title: 'SYN retransmitted',
      note: 'The retransmission timer expires and the client resends SYN with the same sequence number. It reaches the server.',
    });

    pushSegment({
      phase: 'Loss recovery',
      from: 'server',
      to: 'client',
      flags: 'SYN, ACK',
      seq: serverIsn,
      ack: clientIsn + 1,
      length: 0,
      lost: false,
      retransmission: true,
      title: 'SYN-ACK retransmitted',
      note: 'The server resends its SYN-ACK with the same sequence number. This copy reaches the client.',
    });
  } else {
    pushSegment({
      phase: 'Connection setup',
      from: 'server',
      to: 'client',
      flags: 'SYN, ACK',
      seq: serverIsn,
      ack: clientIsn + 1,
      length: 0,
      lost: false,
      retransmission: false,
      title: 'SYN-ACK',
      note: `Server acknowledges the client’s SYN (Ack=${clientIsn + 1}) and advertises its own initial sequence number (${serverIsn}).`,
      serverState: 'SYN_RECEIVED',
    });
  }

  pushSegment({
    phase: 'Connection setup',
    from: 'client',
    to: 'server',
    flags: 'ACK',
    seq: clientIsn + 1,
    ack: serverIsn + 1,
    length: 0,
    lost: false,
    retransmission: false,
    title: 'ACK',
    note: `Client acknowledges the server’s SYN (Ack=${serverIsn + 1}). Both endpoints enter ESTABLISHED.`,
    clientState: 'ESTABLISHED',
    serverState: 'ESTABLISHED',
  });

  // Data transfer ------------------------------------------------------------
  let clientNextSeq = clientIsn + 1;
  const serverNextSeq = serverIsn + 1;

  if (payloadBytes > 0) {
    const dataTitle = 'PSH, ACK with payload';
    const preview = truncatePreview(payload);

    if (condition === 'drop-data') {
      pushSegment({
        phase: 'Loss recovery',
        from: 'client',
        to: 'server',
        flags: 'PSH, ACK',
        seq: clientNextSeq,
        ack: serverNextSeq,
        length: payloadBytes,
        lost: true,
        retransmission: false,
        title: 'Data segment dropped in transit',
        note: `Client sends ${payloadBytes} payload bytes (Seq=${clientNextSeq}, Len=${payloadBytes}). The segment is simulated as lost, so the server never acknowledges it.`,
        payloadPreview: preview,
      });

      pushSegment({
        phase: 'Loss recovery',
        from: 'client',
        to: 'server',
        flags: 'PSH, ACK',
        seq: clientNextSeq,
        ack: serverNextSeq,
        length: payloadBytes,
        lost: false,
        retransmission: true,
        title: 'Data segment retransmitted',
        note: 'The retransmission timer expires. TCP resends the same sequence range; the copy reaches the server.',
        payloadPreview: preview,
      });
    } else {
      pushSegment({
        phase: 'Data transfer',
        from: 'client',
        to: 'server',
        flags: 'PSH, ACK',
        seq: clientNextSeq,
        ack: serverNextSeq,
        length: payloadBytes,
        lost: false,
        retransmission: false,
        title: dataTitle,
        note: `Client sends ${payloadBytes} payload bytes. Payload bytes consume sequence space, so the next client sequence number advances to ${clientNextSeq + payloadBytes}.`,
        payloadPreview: preview,
      });
    }

    clientNextSeq += payloadBytes;

    pushSegment({
      phase: condition === 'drop-data' ? 'Loss recovery' : 'Data transfer',
      from: 'server',
      to: 'client',
      flags: 'ACK',
      seq: serverNextSeq,
      ack: clientNextSeq,
      length: 0,
      lost: false,
      retransmission: false,
      title: 'ACK',
      note: `Server confirms all ${payloadBytes} payload bytes with Ack=${clientNextSeq}. A pure ACK carries no payload and does not advance the server’s sequence number.`,
    });
  }

  // Teardown -----------------------------------------------------------------
  const clientFinSeq = clientNextSeq;
  const serverFinSeq = serverNextSeq;

  pushSegment({
    phase: 'Teardown',
    from: 'client',
    to: 'server',
    flags: 'FIN, ACK',
    seq: clientFinSeq,
    ack: serverFinSeq,
    length: 0,
    lost: false,
    retransmission: false,
    title: 'FIN, ACK',
    note: `Client has no more data and sends FIN (Seq=${clientFinSeq}). FIN consumes one sequence number.`,
    clientState: 'FIN_WAIT_1',
  });

  pushSegment({
    phase: 'Teardown',
    from: 'server',
    to: 'client',
    flags: 'ACK',
    seq: serverFinSeq,
    ack: clientFinSeq + 1,
    length: 0,
    lost: false,
    retransmission: false,
    title: 'ACK of client FIN',
    note: 'Server acknowledges the FIN and enters CLOSE_WAIT. The client moves to FIN_WAIT_2 after receiving this ACK.',
    clientState: 'FIN_WAIT_2',
    serverState: 'CLOSE_WAIT',
  });

  pushSegment({
    phase: 'Teardown',
    from: 'server',
    to: 'client',
    flags: 'FIN, ACK',
    seq: serverFinSeq,
    ack: clientFinSeq + 1,
    length: 0,
    lost: false,
    retransmission: false,
    title: 'FIN, ACK',
    note: `Server finishes its side with FIN (Seq=${serverFinSeq}) and waits in LAST_ACK for the final confirmation.`,
    serverState: 'LAST_ACK',
  });

  pushSegment({
    phase: 'Teardown',
    from: 'client',
    to: 'server',
    flags: 'ACK',
    seq: clientFinSeq + 1,
    ack: serverFinSeq + 1,
    length: 0,
    lost: false,
    retransmission: false,
    title: 'Final ACK',
    note: 'Client acknowledges the server’s FIN. The server is now CLOSED; the client still waits in TIME_WAIT.',
    clientState: 'TIME_WAIT',
    serverState: 'CLOSED',
  });

  pushNotice(
    'Teardown',
    'TIME_WAIT timer expires',
    'The client waits for 2×MSL to absorb stray or delayed segments, then transitions to CLOSED. No real time passes in this simulation.',
    'CLOSED',
    'CLOSED',
  );

  return {
    events,
    clientIsn,
    serverIsn,
    payload,
    payloadLength: payloadBytes,
    condition,
  };
}
