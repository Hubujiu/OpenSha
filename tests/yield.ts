// NSH limits each uninterrupted JavaScript call independently of the test
// timeout. Yield only between completed actions, never inside a transition.
export function yieldBetweenActions() {
  return new Promise<void>(resolve => setTimeout(resolve, 0));
}
