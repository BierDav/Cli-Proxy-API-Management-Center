import type { SVGProps } from 'react';

/** Sidebar icon for the MCP gateway: a hub with linked accounts. */
export function IconSidebarMcpGateway({
  size = 20,
  ...props
}: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      {...props}
    >
      <circle cx="12" cy="12" r="3" />
      <circle cx="5" cy="5" r="2" />
      <circle cx="19" cy="5" r="2" />
      <circle cx="5" cy="19" r="2" />
      <circle cx="19" cy="19" r="2" />
      <path d="m6.5 6.5 3.4 3.4" />
      <path d="m17.5 6.5-3.4 3.4" />
      <path d="m6.5 17.5 3.4-3.4" />
      <path d="m17.5 17.5-3.4-3.4" />
    </svg>
  );
}
