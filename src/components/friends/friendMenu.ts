/** One entry of the ⋯ menu on a person's card or profile. */
export interface FriendMenuOption {
  type: 'removeFriend' | 'blockFriend';
  separator?: boolean;
}

/**
 * The ⋯ menu for a person, from the REAL relationship (the server's connection
 * status for the viewer and this person): "Remove friend" only when the two
 * are accepted friends; anyone can be blocked. Callers pass `true` only for an
 * accepted connection — never for a suggestion or a pending request.
 */
export function friendMenuOptions(areFriends: boolean): FriendMenuOption[] {
  return areFriends
    ? [{ type: 'removeFriend', separator: true }, { type: 'blockFriend' }]
    : [{ type: 'blockFriend' }];
}
