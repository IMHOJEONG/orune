import type { AgentMessage, AgentMessageType, AgentRole } from "@orune/agents";
import { randomUUID } from "node:crypto";

type CreateMessageInput<TPayload> = {
  correlationId: string;
  sequence: number;
  from: AgentMessage["from"];
  to: AgentRole | "harness";
  type: AgentMessageType;
  payload: TPayload;
};

export function createMessage<TPayload>({
  correlationId,
  sequence,
  from,
  to,
  type,
  payload,
}: CreateMessageInput<TPayload>): AgentMessage<TPayload> {
  return {
    id: `msg-${randomUUID()}`,
    correlationId,
    sequence,
    from,
    to,
    type,
    timestamp: new Date().toISOString(),
    payload,
  };
}
