import type { LucideIcon } from 'lucide-react';
import {
  Bookmark,
  BriefcaseBusiness,
  Building2,
  CalendarCheck,
  CalendarDays,
  CircleDot,
  ClipboardList,
  FileCheck2,
  Lightbulb,
  Mail,
  Package,
  ScanFace,
  SquarePen,
  Store,
  Ticket,
  UserPlus,
  UsersRound,
  Wallet,
} from 'lucide-react';
import type { ExploreFeaturedKey, ExplorePlaceKey, StartKey, StuffKey } from './moreLinks';

/** Icons of the More page's destinations (shared by the More page and the phone drawer). */
export const FEATURED_ICONS: Record<ExploreFeaturedKey, LucideIcon> = {
  opportunities: Lightbulb,
  events: CalendarDays,
  marketplace: Store,
};

export const PLACE_ICONS: Record<ExplorePlaceKey, LucideIcon> = {
  communities: UsersRound,
  associations: Building2,
  circles: CircleDot,
  groups: ScanFace,
  people: UserPlus,
};

export const STUFF_ICONS: Record<StuffKey, LucideIcon> = {
  applications: BriefcaseBusiness,
  posted: SquarePen,
  tickets: Ticket,
  hosting: CalendarCheck,
  shop: Store,
  orders: Package,
  requests: ClipboardList,
  invitations: Mail,
  orgApplication: FileCheck2,
  saved: Bookmark,
  wallet: Wallet,
};

export const START_ICONS: Record<StartKey, LucideIcon> = {
  sell: Store,
  organise: Building2,
};
