import type {
  AgentMessage,
  AgentMessageType,
  AgentQueueSnapshot,
  AgentRole,
} from "@orune/agents";

type QueueRecipient = AgentRole | "harness";
type PullFilter = {
  to: QueueRecipient;
  type: AgentMessageType;
  correlationId: string;
};

export class MessageQueue {
  private messages: AgentMessage[] = [];
  private consumedMessageIds = new Set<string>();

  publish(message: AgentMessage) {
    if (this.messages.some((existing) => existing.id === message.id)) {
      throw new Error(`duplicate message id published: ${message.id}`);
    }

    this.messages.push(message);
  }

  publishMany(messages: AgentMessage[]) {
    for (const message of messages) {
      this.publish(message);
    }
  }

  pull<TPayload>(filter: PullFilter): AgentMessage<TPayload>[] {
    const inbox = this.messages.filter(
      (message) =>
        message.to === filter.to &&
        !this.consumedMessageIds.has(message.id) &&
        message.type === filter.type &&
        message.correlationId === filter.correlationId,
    ) as AgentMessage<TPayload>[];

    for (const message of inbox) {
      this.consumedMessageIds.add(message.id);
    }

    return inbox;
  }

  all() {
    return [...this.messages].sort((a, b) => a.sequence - b.sequence);
  }

  pending() {
    return this.messages
      .filter((message) => !this.consumedMessageIds.has(message.id))
      .sort((a, b) => a.sequence - b.sequence);
  }

  snapshot(): AgentQueueSnapshot {
    return {
      messages: this.all(),
      pending: this.pending(),
    };
  }
}
