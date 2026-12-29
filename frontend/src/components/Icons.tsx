import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, className = "", ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      {...rest}
    >
      {children}
    </svg>
  );
}

export const MailIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
  </Svg>
);

export const CalendarIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M16 3v4M8 3v4M3 10h18" />
  </Svg>
);

export const PeopleIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3 19a6 6 0 0 1 12 0" />
    <circle cx="17" cy="9" r="2.2" />
    <path d="M16.5 14a4.5 4.5 0 0 1 4.5 4.5" />
  </Svg>
);

export const CheckIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m5 12 5 5L20 7" />
  </Svg>
);

export const TaskIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="m8.5 12.5 2.5 2.5 5-5" />
  </Svg>
);

export const CloudIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M17.5 19H7a4 4 0 0 1-.8-7.9A5.5 5.5 0 0 1 17 10a4 4 0 0 1 .5 9Z" />
  </Svg>
);

export const GridIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="4" width="6" height="6" rx="1" />
    <rect x="14" y="4" width="6" height="6" rx="1" />
    <rect x="4" y="14" width="6" height="6" rx="1" />
    <rect x="14" y="14" width="6" height="6" rx="1" />
  </Svg>
);

export const SearchIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </Svg>
);

export const BellIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z" />
    <path d="M10 21a2 2 0 0 0 4 0" />
  </Svg>
);

export const InboxIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 13V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7l-2 6H6l-2-6Z" />
    <path d="M4 13h4l2 3h4l2-3h4" />
  </Svg>
);

export const SendIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M22 2 11 13" />
    <path d="m22 2-7 20-4-9-9-4 20-7Z" />
  </Svg>
);

export const DraftIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
  </Svg>
);

export const TrashIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
  </Svg>
);

export const ArchiveIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="4" rx="1" />
    <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
  </Svg>
);

export const ShieldAlertIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" />
    <path d="M12 8v4M12 16h.01" />
  </Svg>
);

export const FolderIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
  </Svg>
);

export const NoteIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 4h14v12l-4 4H5V4Z" />
    <path d="M15 20v-4h4" />
  </Svg>
);

export const ReplyIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m9 17-5-5 5-5" />
    <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
  </Svg>
);

export const ReplyAllIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m7 17-5-5 5-5M12 17l-5-5 5-5" />
    <path d="M22 18v-2a4 4 0 0 0-4-4H7" />
  </Svg>
);

export const ForwardIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m15 17 5-5-5-5" />
    <path d="M4 18v-2a4 4 0 0 1 4-4h12" />
  </Svg>
);

export const FlagIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M5 21V4h11l-1.5 4L16 12H5" />
  </Svg>
);

export const PinIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 3h6l-1 6 3 3H7l3-3-1-6ZM12 12v9" />
  </Svg>
);

export const PaperclipIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m21 11.5-9.2 9.2a5 5 0 0 1-7-7l9.2-9.2a3.3 3.3 0 0 1 4.7 4.7l-9.2 9.2a1.7 1.7 0 0 1-2.4-2.4L15 8.2" />
  </Svg>
);

export const SparkleIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3 14.3 9.7 21 12l-6.7 2.3L12 21l-2.3-6.7L3 12l6.7-2.3L12 3Z" />
  </Svg>
);

export const RefreshIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M21 12a9 9 0 1 1-3-6.7L21 8" />
    <path d="M21 3v5h-5" />
  </Svg>
);

export const FilterIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 6h16M7 12h10M10 18h4" />
  </Svg>
);

export const SortIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m7 4-3 3 3 3M4 7h11M17 20l3-3-3-3M20 17H9" />
  </Svg>
);

export const PrintIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <rect x="6" y="14" width="12" height="7" />
  </Svg>
);

export const SettingsIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1Z" />
  </Svg>
);

export const CloseIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Svg>
);

export const ChevronDownIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m6 9 6 6 6-6" />
  </Svg>
);

export const ChevronRightIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m9 18 6-6-6-6" />
  </Svg>
);

export const CopyIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </Svg>
);

export const ClockIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </Svg>
);

export const TagIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z" />
    <circle cx="7.5" cy="7.5" r="1.2" />
  </Svg>
);

export const DownloadIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M12 3v12m0 0-4-4m4 4 4-4M4 20h16" />
  </Svg>
);

export const NewMailIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <path d="m3 7 9 6 9-6" />
    <path d="M19 14v6M16 17h6" strokeWidth={2} />
  </Svg>
);

export const AppLauncherIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <circle cx="4" cy="4" r="1.4" />
    <circle cx="10" cy="4" r="1.4" />
    <circle cx="16" cy="4" r="1.4" />
    <circle cx="4" cy="10" r="1.4" />
    <circle cx="10" cy="10" r="1.4" />
    <circle cx="16" cy="10" r="1.4" />
    <circle cx="4" cy="16" r="1.4" />
    <circle cx="10" cy="16" r="1.4" />
    <circle cx="16" cy="16" r="1.4" />
  </svg>
);

export const HamburgerIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 6h16M4 12h16M4 18h16" />
  </Svg>
);

export const MoreDotsIcon = ({ size = 18 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <circle cx="4" cy="10" r="1.4" />
    <circle cx="10" cy="10" r="1.4" />
    <circle cx="16" cy="10" r="1.4" />
  </svg>
);

export const ComposeNewIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
    <path d="M18.5 3.5a1.5 1.5 0 0 1 2 2L11 15l-3 1 1-3 9.5-9.5Z" />
  </Svg>
);

export const IgnoreIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M11 5 6 9H3v6h3l5 4V5Z" />
    <path d="m16 9 5 6M21 9l-5 6" />
  </Svg>
);

export const BlockIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M3 19a6 6 0 0 1 9.5-4.8" />
    <circle cx="17.5" cy="16.5" r="3.5" />
    <path d="m15 19 5-5" />
  </Svg>
);

export const MeetingIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="16" height="16" rx="2.5" />
    <path d="M3 9h16M8 2v4M14 2v4" />
    <circle cx="17" cy="17" r="4.5" fill="#744da9" stroke="#744da9" />
    <path d="m17.5 15-2 2 2 2M15.5 17h3.2" stroke="white" strokeWidth={1.3} />
  </Svg>
);

export const TeamsShareIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="13" cy="7" r="3" />
    <path d="M8.5 19v-1a4.5 4.5 0 0 1 9 0v1" />
    <rect x="3" y="10" width="8.5" height="8.5" rx="1.5" fill="#616161" stroke="#616161" />
    <path d="M5.5 12.5h3.5M7.25 12.5v4" stroke="white" strokeWidth={1.4} />
  </Svg>
);

export const SweepIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M18 3 9 12" />
    <path d="M6.5 12.5 11.5 17.5 7 21l-4-4 3.5-4.5Z" />
    <path d="M10 13 6 17" />
  </Svg>
);

export const MoveFolderIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
    <circle cx="15.5" cy="13.5" r="4.5" fill="#0f6cbd" stroke="#0f6cbd" />
    <path d="m15.5 11.3 2.2 2.2-2.2 2.2M13.3 13.5h4.2" stroke="white" strokeWidth={1.4} />
  </Svg>
);

export const RulesFolderIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v4" />
    <path d="M3 7v10a2 2 0 0 0 2 2h6" />
    <rect x="11.5" y="12.5" width="9.5" height="6.5" rx="1" fill="#616161" stroke="#616161" />
    <path d="m11.8 13.2 4.4 3 4.4-3" stroke="white" strokeWidth={1.2} />
  </Svg>
);

export const QuickStepIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
    <path
      d="M11.5 2 4.5 11h5l-1 7 7-9h-5l1-7Z"
      fill="#f5c542"
      stroke="#b78103"
      strokeWidth={1.1}
      strokeLinejoin="round"
    />
  </svg>
);

export const MailOpenIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 9 12 3l9 6v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9Z" />
    <path d="m3 9 9 6 9-6" />
  </Svg>
);

export const PolicyIcon = (p: IconProps) => (
  <Svg {...p}>
    <rect x="3" y="4" width="18" height="4" rx="1" stroke="#0f6cbd" />
    <path d="M5 8v10a2 2 0 0 0 2 2h7" stroke="#0f6cbd" />
    <circle cx="17" cy="15.5" r="4" fill="#0f6cbd" stroke="#0f6cbd" />
    <circle cx="17" cy="15.5" r="1.4" fill="white" stroke="none" />
  </Svg>
);

export const PhishingIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M3 10 12 15l9-5v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8Z" />
    <path d="M3 10 8 7m13 3-5-3" />
    <path d="M12 3v8a2 2 0 0 0 4 0V9" stroke="#d13438" strokeWidth={1.7} />
    <circle cx="12" cy="3" r="1" fill="#d13438" stroke="none" />
  </Svg>
);

export const VivaInsightsIcon = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 3 5 10l7 11 7-11-7-7Z" fill="#5c8df6" />
    <path d="M12 3 5 10l7 4V3Z" fill="#8fb3ff" />
    <path d="M12 10.5c-.9-1-2.5-.8-3 .4-.5 1.3.4 2.5 3 4.1 2.6-1.6 3.5-2.8 3-4.1-.5-1.2-2.1-1.4-3-.4Z" fill="#e8f0fe" />
  </svg>
);

export const DiscoverGroupsIcon = (p: IconProps) => (
  <Svg {...p}>
    <circle cx="12" cy="7" r="3" />
    <path d="M7.5 19a4.5 4.5 0 0 1 9 0" />
    <circle cx="5.5" cy="9.5" r="2.2" />
    <path d="M2 19a3.5 3.5 0 0 1 4.5-3.3" />
    <circle cx="18.5" cy="9.5" r="2.2" />
    <path d="M17.5 15.7A3.5 3.5 0 0 1 22 19" />
  </Svg>
);

export const UndoIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a4.5 4.5 0 0 1 0 9H12" />
  </Svg>
);

export const ChevronUpIcon = (p: IconProps) => (
  <Svg {...p}>
    <path d="m18 15-6-6-6 6" />
  </Svg>
);

export function CopilotLogo({ size = 24 }: { size?: number }) {
  return (
    <img
      src="https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg/microsoft-copilot.svg"
      alt="Copilot"
      width={size}
      height={size}
      className="shrink-0 object-contain"
    />
  );
}
