export type ExtensionStatus = 'available' | 'busy' | 'dnd' | 'offline';

export type TargetKind = 'extension' | 'group' | 'voicemail' | 'external';

/** A place a call can be sent to. See the table in docs/routing.md. */
export type Target = { kind: TargetKind; id: string };

export type Extension = {
  number: string;
  /** Name of the user or room. */
  name: string;
  status: ExtensionStatus;
  /** Set by the user in the phone app. null = no forward. */
  forwardTo: Target | null;
  /** Id of the voicemail box of this extension. */
  voicemailBox: string;
};

export type RingGroup = {
  number: string;
  name: string;
  /** Extension numbers. */
  members: string[];
  /** Read by the media server. */
  strategy: 'all' | 'round-robin';
};

/** Opening hours of one day. Minutes after midnight, local time. */
export type DayHours = { openMinute: number; closeMinute: number };

/** Local time of the site. day: 0 = Monday ... 6 = Sunday. */
export type LocalTime = { day: number; minute: number };

export type Site = {
  id: string;
  name: string;
  /** For display only. Times given to this module are already local. */
  timezone: string;
  /** 7 entries, Monday first. null = not open on that day. */
  hours: (DayHours | null)[];
  /** Where calls go when the site is closed. Never an extension. */
  closedTarget: Target;
  /** Number of the ring group of the operator. */
  operatorGroup: string;
  holdMusic: string;
  extensions: Extension[];
  groups: RingGroup[];
};

export type RouteResult = {
  /** The number as it was dialed. */
  dialed: string;
  /** Where the call goes. null = the number is not known on this site. */
  target: Target | null;
  /** Short free text for the call log. */
  note: string;
};
