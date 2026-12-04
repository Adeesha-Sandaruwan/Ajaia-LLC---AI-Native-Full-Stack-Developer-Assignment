"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Users } from "lucide-react";

type Collaborator = { tabId: string; userId: string; name: string; email: string; seenAt: number };

export function CollaborationPresence({
  client,
  documentId,
  userId,
  name,
  email,
  demoMode,
}: {
  client: SupabaseClient | null;
  documentId: string;
  userId: string;
  name: string;
  email: string;
  demoMode: boolean;
}) {
  const [people, setPeople] = useState<Collaborator[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const tabId = crypto.randomUUID();
    if (demoMode) {
      const channel = new BroadcastChannel(`paper-presence:${documentId}`);
      const peers = new Map<string, Collaborator>();
      const update = () => setPeople([{ tabId, userId, name, email, seenAt: Date.now() }, ...peers.values()]);
      const announce = () => channel.postMessage({ type: "join", person: { tabId, userId, name, email, seenAt: Date.now() } satisfies Collaborator });
      channel.onmessage = (event: MessageEvent<{ type: string; person?: Collaborator; tabId?: string }>) => {
        if (event.data.type === "join" && event.data.person && event.data.person.tabId !== tabId) peers.set(event.data.person.tabId, event.data.person);
        if (event.data.type === "leave" && event.data.tabId) peers.delete(event.data.tabId);
        update();
      };
      announce();
      update();
      const readyTimer = window.setTimeout(() => setReady(true), 0);
      const heartbeat = window.setInterval(announce, 5000);
      const staleCheck = window.setInterval(() => {
        const cutoff = Date.now() - 15_000;
        for (const [id, person] of peers) if (person.seenAt < cutoff) peers.delete(id);
        update();
      }, 6000);
      return () => {
        window.clearInterval(heartbeat);
        window.clearInterval(staleCheck);
        window.clearTimeout(readyTimer);
        channel.postMessage({ type: "leave", tabId });
        channel.close();
      };
    }
    if (!client) return;

    const channel = client.channel(`document:${documentId}`, {
      config: { private: true, presence: { key: userId } },
    });
    const sync = () => {
      const state = channel.presenceState() as Record<string, Array<{ userId?: string; name?: string; email?: string }>>;
      const current = Object.values(state).flat().map((person, index) => ({
        tabId: `${person.userId ?? "person"}-${index}`,
        userId: person.userId ?? "",
        name: person.name ?? "Collaborator",
        email: person.email ?? "",
        seenAt: Date.now(),
      }));
      setPeople(current);
    };
    channel.on("presence", { event: "sync" }, sync);
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setReady(true);
        void channel.track({ userId, name, email, joinedAt: new Date().toISOString() });
      }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setReady(false);
    });
    return () => { void client.removeChannel(channel); };
  }, [client, documentId, userId, name, email, demoMode]);

  const uniquePeople = people.filter((person, index, list) => list.findIndex((candidate) => candidate.userId === person.userId && candidate.tabId === person.tabId) === index);
  return <div className={`collaboration-presence ${ready ? "presence-ready" : ""}`} aria-live="polite" title={uniquePeople.map((person) => person.name).join(", ") || "Collaboration presence"}>
    <Users size={14} />
    <span>{ready ? uniquePeople.length > 1 ? `${uniquePeople.length} here` : "You’re here" : "Connecting"}</span>
    {uniquePeople.length > 1 && <span className="presence-avatars">{uniquePeople.slice(0, 3).map((person) => <span key={person.tabId} title={person.name}>{person.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>)}</span>}
  </div>;
}
