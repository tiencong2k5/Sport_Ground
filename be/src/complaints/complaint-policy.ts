export type ComplaintStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'WAITING_RESPONSE'
  | 'RESOLVED'
  | 'CLOSED'
  | 'REJECTED';

const transitions: Record<ComplaintStatus, readonly ComplaintStatus[]> = {
  OPEN: ['IN_PROGRESS'],
  IN_PROGRESS: ['WAITING_RESPONSE', 'RESOLVED'],
  WAITING_RESPONSE: ['IN_PROGRESS', 'RESOLVED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
  REJECTED: ['CLOSED'],
};

export function canTransitionComplaint(
  current: string,
  next: string,
): boolean {
  return current in transitions &&
    next in transitions &&
    (current === next || transitions[current as ComplaintStatus].includes(next as ComplaintStatus));
}
