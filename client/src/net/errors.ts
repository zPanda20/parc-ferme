import type { ErrorCode } from '../../../shared/protocol';

export const ERROR_TEXT: Record<ErrorCode, string> = {
  'bad-message': 'The server didn’t understand that. Reload the page and try again.',
  'bad-name': 'Enter a name of 1 to 20 characters.',
  'name-taken': 'Someone in that room already has this name. Pick another.',
  'no-such-room': 'There is no room with that code.',
  'room-full': 'That room is full.',
  'bad-token': 'Your place in that room is gone. Join again with the code.',
  'not-in-room': 'You are not in a room.',
  'already-in-room': 'You are already in a room.',
  'seat-taken': 'Someone just took that seat.',
  'no-such-seat': 'That seat doesn’t exist.',
  'no-such-track': 'That track doesn’t exist.',
  'track-not-ready': 'The track is still being prepared.',
  'bad-teams': 'Those teams can’t race together. Choose again.',
  'bad-strategy': 'That plan doesn’t fit this race. Check the laps of the stops.',
  'not-your-car': 'That isn’t your car.',
  'season-on': 'A season is on. Finish it or end it first.',
  'host-only': 'Only the host can do that.',
  'wrong-phase': 'That can’t be done right now.',
  'too-fast': 'Too many clicks at once. Wait a second.',
  'server-error': 'Something went wrong on the server.',
};
