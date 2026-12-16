/**
 * MQTT teaching helpers for the browser simulator.
 *
 * Topic matching follows the MQTT 3.1.1 / 5.0 wildcard rules: `+` matches one
 * level, `#` matches any number of trailing levels, and filters starting with a
 * wildcard do not match topics that start with `$`.
 */

export type TopicValidation = { ok: true } | { ok: false; error: string };

export function validateSubscriptionFilter(filter: string): TopicValidation {
  const value = filter.trim();
  if (!value) return { ok: false, error: 'Enter a topic filter before subscribing.' };
  if (new TextEncoder().encode(value).byteLength > 65535) {
    return { ok: false, error: 'Topic filters cannot exceed 65,535 bytes.' };
  }

  const levels = value.split('/');
  for (let index = 0; index < levels.length; index += 1) {
    const level = levels[index];
    if (level.includes('#') && (level !== '#' || index !== levels.length - 1)) {
      return {
        ok: false,
        error: 'Multi-level wildcard "#" must occupy the entire final level (for example sensors/#).',
      };
    }
    if (level.includes('+') && level !== '+') {
      return {
        ok: false,
        error: 'Single-level wildcard "+" must occupy an entire level on its own (for example sensors/+/temp).',
      };
    }
  }

  return { ok: true };
}

export function validatePublishTopic(topic: string): TopicValidation {
  const value = topic.trim();
  if (!value) return { ok: false, error: 'Publish topic cannot be empty.' };
  if (value.includes('\u0000')) {
    return { ok: false, error: 'Topic names cannot contain a null character.' };
  }
  if (new TextEncoder().encode(value).byteLength > 65535) {
    return { ok: false, error: 'Topic names cannot exceed 65,535 bytes.' };
  }
  if (value.includes('#') || value.includes('+')) {
    return {
      ok: false,
      error: 'Publish topics cannot contain wildcards. Wildcards (# and +) are only valid in subscription filters.',
    };
  }
  return { ok: true };
}

export function topicMatches(filter: string, topic: string): boolean {
  const filterLevels = filter.split('/');
  const topicLevels = topic.split('/');

  // MQTT specification: a filter starting with a wildcard does not match
  // topics whose first character is `$` (for example $SYS telemetry).
  if (topic.startsWith('$') && (filterLevels[0] === '#' || filterLevels[0] === '+')) {
    return false;
  }

  for (let index = 0; index < filterLevels.length; index += 1) {
    const level = filterLevels[index];
    if (level === '#') {
      // Multi-level wildcard matches the parent level and any child levels.
      return index === filterLevels.length - 1;
    }
    if (index >= topicLevels.length) return false;
    if (level !== '+' && level !== topicLevels[index]) return false;
  }

  return filterLevels.length === topicLevels.length;
}

export interface MqttQosPacket {
  packet: 'PUBLISH' | 'PUBACK' | 'PUBREC' | 'PUBREL' | 'PUBCOMP';
  from: 'publisher' | 'broker';
  to: 'publisher' | 'broker';
  deliversToSubscribers: boolean;
  note: string;
}

export function qosExchange(qos: 0 | 1 | 2, messageId: number | null): MqttQosPacket[] {
  const idLabel = messageId === null ? '' : ` (id ${messageId})`;

  if (qos === 0) {
    return [
      {
        packet: 'PUBLISH',
        from: 'publisher',
        to: 'broker',
        deliversToSubscribers: true,
        note: 'Fire-and-forget: the broker forwards the message with no acknowledgement or retry.',
      },
    ];
  }

  if (qos === 1) {
    return [
      {
        packet: 'PUBLISH',
        from: 'publisher',
        to: 'broker',
        deliversToSubscribers: true,
        note: `At-least-once delivery: the broker forwards the message${idLabel}. A retransmission can cause a duplicate.`,
      },
      {
        packet: 'PUBACK',
        from: 'broker',
        to: 'publisher',
        deliversToSubscribers: false,
        note: 'Broker confirms receipt so the publisher can discard its retry copy.',
      },
    ];
  }

  return [
    {
      packet: 'PUBLISH',
      from: 'publisher',
      to: 'broker',
      deliversToSubscribers: false,
      note: `Exactly-once exchange starts${idLabel}. The broker stores the message but does not forward it yet.`,
    },
    {
      packet: 'PUBREC',
      from: 'broker',
      to: 'publisher',
      deliversToSubscribers: false,
      note: 'Broker confirms it received and stored the message.',
    },
    {
      packet: 'PUBREL',
      from: 'publisher',
      to: 'broker',
      deliversToSubscribers: true,
      note: 'Publisher releases the message. The broker forwards it to matching subscribers once.',
    },
    {
      packet: 'PUBCOMP',
      from: 'broker',
      to: 'publisher',
      deliversToSubscribers: false,
      note: 'Broker confirms the exchange is complete; the stored message ID can be discarded.',
    },
  ];
}
