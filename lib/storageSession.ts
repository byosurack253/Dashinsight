export interface CapturedSession {
  generation: number;
  accountId: string | null;
}

export function createSessionGuard() {
  let generation = 0;
  let accountId: string | null = null;

  return {
    transition(next: string | null) {
      generation += 1;
      accountId = next && next !== 'signed-out' ? next : null;
      return { generation, accountId };
    },
    retry() {
      generation += 1;
      return { generation, accountId };
    },
    unmount() {
      generation += 1;
      accountId = null;
      return { generation, accountId };
    },
    capture(): CapturedSession {
      return { generation, accountId };
    },
    isCurrent(captured: CapturedSession) {
      return captured.generation === generation && captured.accountId === accountId && accountId !== null;
    },
    snapshot() {
      return { generation, accountId };
    },
  };
}
