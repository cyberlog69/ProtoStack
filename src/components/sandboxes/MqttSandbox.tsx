'use client';

import React, { useRef, useState } from 'react';
import { Cpu, Server, Smartphone, Send, Radio, Trash2 } from 'lucide-react';
import {
  qosExchange,
  topicMatches,
  validatePublishTopic,
  validateSubscriptionFilter,
} from '@/lib/mqtt';

interface MqttMessage {
  id: string;
  topic: string;
  payload: string;
  qos: 0 | 1 | 2;
  timestamp: string;
  retain: boolean;
  kind: 'publish' | 'retained';
  recipients: string[];
  exchange: ReturnType<typeof qosExchange>;
}

interface RetainedMessage {
  topic: string;
  payload: string;
  qos: 0 | 1 | 2;
}

const inputClass =
  'min-h-[40px] w-full border border-console-line bg-console-panel px-3 py-2 font-mono text-xs text-console-text placeholder:text-console-dim focus:border-console-lime/60 focus:outline-none';

const SUBSCRIPTION_PRESETS = ['smart-home/#', 'smart-home/+/temp', '+/livingroom/temp', '$SYS/#'];

export default function MqttSandbox() {
  const [topic, setTopic] = useState('smart-home/livingroom/temp');
  const [temperature, setTemperature] = useState(24.2);
  const [humidity, setHumidity] = useState(55);
  const [qos, setQos] = useState<0 | 1 | 2>(1);
  const [retain, setRetain] = useState(false);

  const [messages, setMessages] = useState<MqttMessage[]>([]);
  const [retained, setRetained] = useState<Record<string, RetainedMessage>>({});
  const [activeSubscribers, setActiveSubscribers] = useState<string[]>([
    'smart-home/livingroom/temp',
    'smart-home/+/temp',
  ]);
  const [newSubTopic, setNewSubTopic] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const messageCounter = useRef(0);

  const appendMessage = (message: MqttMessage) => {
    setMessages((previous) => [message, ...previous].slice(0, 20));
  };

  const handlePublish = () => {
    const trimmedTopic = topic.trim();
    const validation = validatePublishTopic(trimmedTopic);
    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }

    const payload = JSON.stringify({
      temp: Number(temperature.toFixed(1)),
      humidity: Math.round(humidity),
      unit: 'C',
    });

    const recipients = activeSubscribers.filter((filter) => topicMatches(filter, trimmedTopic));
    const timeStr = new Date().toTimeString().split(' ')[0];
    messageCounter.current += 1;
    const messageId = qos === 0 ? null : messageCounter.current;

    appendMessage({
      id: `msg-${Date.now()}-${messageCounter.current}`,
      topic: trimmedTopic,
      payload,
      qos,
      timestamp: timeStr,
      retain,
      kind: 'publish',
      recipients,
      exchange: qosExchange(qos, messageId),
    });

    if (retain) {
      setRetained((previous) => ({
        ...previous,
        [trimmedTopic]: { topic: trimmedTopic, payload, qos },
      }));
    }

    setFormError(null);
  };

  const handleAddSubscriber = (event: React.FormEvent) => {
    event.preventDefault();
    const filter = newSubTopic.trim();
    const validation = validateSubscriptionFilter(filter);

    if (!validation.ok) {
      setFormError(validation.error);
      return;
    }
    if (activeSubscribers.includes(filter)) {
      setFormError('That subscription filter already exists.');
      return;
    }

    setActiveSubscribers((previous) => [...previous, filter]);
    setNewSubTopic('');
    setFormError(null);

    // A retained message is delivered immediately to a new matching subscriber.
    const matchingRetained = Object.values(retained).filter((entry) =>
      topicMatches(filter, entry.topic),
    );
    for (const entry of matchingRetained) {
      messageCounter.current += 1;
      appendMessage({
        id: `retained-${Date.now()}-${entry.topic}-${messageCounter.current}`,
        topic: entry.topic,
        payload: entry.payload,
        qos: entry.qos,
        timestamp: new Date().toTimeString().split(' ')[0],
        retain: true,
        kind: 'retained',
        recipients: [filter],
        exchange: [],
      });
    }
  };

  const handleRemoveSubscriber = (filter: string) => {
    setActiveSubscribers((previous) => previous.filter((entry) => entry !== filter));
  };

  const handleClearLog = () => {
    setMessages([]);
    setRetained({});
    messageCounter.current = 0;
  };

  const retainedCount = Object.keys(retained).length;
  const matchingPreview = validatePublishTopic(topic).ok
    ? activeSubscribers.filter((filter) => topicMatches(filter, topic.trim()))
    : [];

  return (
    <div className="overflow-hidden rounded-2xl border border-console-line bg-console-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-console-line px-5 py-4">
        <div className="min-w-0">
          <h3 className="flex flex-wrap items-center gap-2 text-base font-bold text-console-text">
            <Cpu className="h-4 w-4 text-console-amber" aria-hidden="true" />
            MQTT Pub/Sub Simulator
            <span className="border border-console-amber/40 bg-console-amber/10 px-2 py-0.5 font-mono text-[10px] font-normal uppercase tracking-[0.08em] text-console-amber">
              Simulated broker
            </span>
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-console-muted">
            Models MQTT topic matching (<code>+</code>, <code>#</code>, and the <code>$SYS</code> rule), wildcard
            validation, retained delivery and the QoS 0/1/2 packet exchange locally. No broker connection is opened and
            nothing is published to port 1883.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 border border-console-line bg-console-bg px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
          <Radio className="h-3 w-3" aria-hidden="true" />
          No network connection
        </span>
      </div>

      <div className="grid gap-0 lg:grid-cols-3">
        {/* Publisher */}
        <div className="space-y-4 border-b border-console-line p-5 lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-2 text-sm font-bold text-console-text">
            <Cpu className="h-4 w-4 text-console-lime" aria-hidden="true" />
            <span>Virtual Sensor (Publisher)</span>
          </div>

          <div>
            <label htmlFor="mqtt-topic" className="label-mono block">
              Topic name
            </label>
            <input
              id="mqtt-topic"
              type="text"
              value={topic}
              onChange={(event) => setTopic(event.target.value)}
              spellCheck={false}
              className={`${inputClass} mt-1.5`}
            />
            <p className="mt-1 text-[10px] leading-snug text-console-dim">
              Publish topics cannot contain wildcards. Currently matches{' '}
              <span className="text-console-cyan">{matchingPreview.length}</span> of {activeSubscribers.length} filters.
            </p>
          </div>

          <div>
            <div className="flex justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
              <label htmlFor="mqtt-temperature">Simulated temperature</label>
              <span className="text-console-text">{temperature.toFixed(1)} °C</span>
            </div>
            <input
              id="mqtt-temperature"
              type="range"
              min={10}
              max={45}
              step={0.1}
              value={temperature}
              onChange={(event) => setTemperature(parseFloat(event.target.value))}
              className="mt-2 w-full accent-[#b8f36b]"
            />
          </div>

          <div>
            <div className="flex justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.08em] text-console-dim">
              <label htmlFor="mqtt-humidity">Humidity</label>
              <span className="text-console-text">{humidity}%</span>
            </div>
            <input
              id="mqtt-humidity"
              type="range"
              min={20}
              max={95}
              value={humidity}
              onChange={(event) => setHumidity(parseInt(event.target.value, 10))}
              className="mt-2 w-full accent-[#5bd6e8]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="label-mono block">QoS tier</span>
              <div className="mt-1.5 flex gap-1" role="group" aria-label="MQTT QoS tier">
                {([0, 1, 2] as const).map((level) => (
                  <button
                    key={level}
                    type="button"
                    onClick={() => setQos(level)}
                    aria-pressed={qos === level}
                    className={`min-h-[34px] flex-1 border py-1 font-mono text-xs font-bold transition-colors ${
                      qos === level
                        ? 'border-console-amber/50 bg-console-amber/15 text-console-amber'
                        : 'border-console-line bg-console-bg text-console-dim hover:text-console-text'
                    }`}
                  >
                    Q{level}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="label-mono block">Retain flag</span>
              <button
                type="button"
                onClick={() => setRetain((previous) => !previous)}
                aria-pressed={retain}
                className={`mt-1.5 min-h-[34px] w-full border py-1 font-mono text-xs font-bold transition-colors ${
                  retain
                    ? 'border-console-cyan/50 bg-console-cyan/15 text-console-cyan'
                    : 'border-console-line bg-console-bg text-console-dim hover:text-console-text'
                }`}
              >
                {retain ? 'RETAIN: ON' : 'RETAIN: OFF'}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePublish}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 border border-console-lime bg-console-lime px-4 py-2 text-xs font-bold text-console-bg transition-colors hover:bg-lime-300"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            Publish MQTT message
          </button>

          {formError && (
            <p role="alert" className="border border-rose-500/40 bg-rose-500/10 p-2.5 font-mono text-[11px] text-rose-200">
              {formError}
            </p>
          )}
        </div>

        {/* Subscribers */}
        <div className="space-y-4 border-b border-console-line p-5 lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-2 text-sm font-bold text-console-text">
            <Smartphone className="h-4 w-4 text-console-cyan" aria-hidden="true" />
            <span>Subscribed Clients</span>
          </div>

          <p className="text-xs leading-relaxed text-console-muted">
            A publish is delivered only to filters that match the topic. A filter with a leading wildcard does not
            match <code>$SYS</code> topics. Adding a subscriber replays retained messages that match its filter.
          </p>

          <form onSubmit={handleAddSubscriber} className="flex gap-2">
            <label htmlFor="mqtt-subscription" className="sr-only">
              Subscription topic filter
            </label>
            <input
              id="mqtt-subscription"
              type="text"
              value={newSubTopic}
              onChange={(event) => setNewSubTopic(event.target.value)}
              placeholder="e.g. smart-home/#"
              spellCheck={false}
              className={`${inputClass} min-w-0 flex-1`}
            />
            <button
              type="submit"
              className="min-h-[40px] shrink-0 border border-console-cyan/50 bg-console-cyan/15 px-3 py-1.5 text-xs font-semibold text-console-cyan transition-colors hover:bg-console-cyan/25"
            >
              Subscribe
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {SUBSCRIPTION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setNewSubTopic(preset)}
                className="border border-console-line bg-console-bg px-2 py-1 font-mono text-[10px] text-console-muted transition-colors hover:border-console-strong hover:text-console-text"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <span className="label-mono block">Active filters ({activeSubscribers.length})</span>
            {activeSubscribers.map((filter) => (
              <div
                key={filter}
                className="flex items-center justify-between gap-2 border border-console-line bg-console-bg px-2.5 py-2 font-mono text-xs"
              >
                <span className="truncate text-console-cyan">{filter}</span>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="border border-console-lime/30 bg-console-lime/10 px-1.5 py-0.5 text-[9px] uppercase tracking-[0.06em] text-console-lime">
                    Listening
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSubscriber(filter)}
                    className="text-console-dim transition-colors hover:text-rose-300"
                    aria-label={`Unsubscribe ${filter}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
            {activeSubscribers.length === 0 && (
              <p className="border border-dashed border-console-line bg-console-bg px-3 py-3 font-mono text-[11px] text-console-dim">
                No subscribers. Publishes are accepted by the model but not delivered.
              </p>
            )}
          </div>
        </div>

        {/* Log */}
        <div className="space-y-3 p-5 font-mono">
          <div className="flex items-center justify-between gap-2 text-sm font-bold text-console-text">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-console-cyan" aria-hidden="true" />
              <span>Dispatch Log</span>
            </div>
            <button
              type="button"
              onClick={handleClearLog}
              className="text-[10px] uppercase tracking-[0.08em] text-console-dim transition-colors hover:text-console-text"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap gap-2 text-[10px] text-console-dim">
            <span className="border border-console-line bg-console-bg px-1.5 py-0.5">
              Retained topics: {retainedCount}
            </span>
            <span className="border border-console-line bg-console-bg px-1.5 py-0.5">
              Log entries: {messages.length}
            </span>
          </div>

          <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1" aria-live="polite">
            {messages.length === 0 ? (
              <p className="text-[11px] leading-relaxed text-console-dim">
                Publish a message to see which subscription filters match, which QoS packets the model exchanges, and
                what a new subscriber would receive from retained storage.
              </p>
            ) : (
              messages.map((message) => (
                <div key={message.id} className="space-y-1.5 border border-console-line bg-console-bg p-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-console-dim">
                    <span
                      className={
                        message.kind === 'retained'
                          ? 'font-bold text-console-cyan'
                          : 'font-bold text-console-amber'
                      }
                    >
                      {message.kind === 'retained' ? 'RETAINED DELIVERY' : `PUBLISH [QoS ${message.qos}]`}
                    </span>
                    <span>{message.timestamp}</span>
                  </div>
                  <div className="break-all text-[11px] text-console-muted">
                    Topic: <span className="font-bold text-console-lime">{message.topic}</span>
                  </div>
                  <div className="break-all border border-console-line bg-console-panel p-1.5 text-[11px] text-console-muted">
                    {message.payload}
                  </div>
                  {message.exchange.length > 0 && (
                    <ol className="space-y-1 border border-console-line bg-console-panel p-2 text-[10px] text-console-muted">
                      {message.exchange.map((packet, index) => (
                        <li key={`${message.id}-${packet.packet}-${index}`} className="leading-snug">
                          <span className="text-console-cyan">
                            {packet.from} → {packet.to}
                          </span>{' '}
                          <span className="font-bold text-console-text">{packet.packet}</span>
                          {packet.deliversToSubscribers && (
                            <span className="text-console-lime"> · forwards to subscribers</span>
                          )}
                          <span className="block text-console-dim">{packet.note}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                  <div className="break-all text-[10px] text-console-dim">
                    Delivered to:{' '}
                    {message.recipients.length > 0 ? (
                      <span className="text-console-cyan">{message.recipients.join(', ')}</span>
                    ) : (
                      <span className="text-rose-300">no matching subscribers</span>
                    )}
                    {message.retain && <span className="ml-1 text-console-cyan">(retain)</span>}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
