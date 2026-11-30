// Single source of site navigation (implementation plan §1). Developer-owned, not CMS content.
// Labels follow the plan; client sign-off is pending (S1, S10).

export interface NavLink {
  label: string;
  href: string;
}

export interface NavGroup {
  kind: 'group';
  label: string;
  links: NavLink[];
}

export interface NavCallToAction extends NavLink {
  kind: 'cta';
}

export type NavItem = NavGroup | NavCallToAction;

export const primaryNavigation: NavItem[] = [
  {
    kind: 'group',
    label: 'About',
    links: [
      { label: 'What We Do', href: '/about/' },
      { label: 'Who We Are', href: '/about/who-we-are/' },
    ],
  },
  {
    kind: 'group',
    label: 'Services',
    links: [
      { label: 'Services overview', href: '/services/' },
      { label: 'Corporate', href: '/services/corporate/' },
      { label: 'Non-Corporate', href: '/services/non-corporate/' },
      { label: 'Training', href: '/services/training/' },
    ],
  },
  {
    kind: 'group',
    label: 'Insights',
    links: [
      { label: 'Insights overview', href: '/insights/' },
      { label: 'Professional Speaker Services', href: '/insights/speakers/' },
    ],
  },
  {
    kind: 'group',
    label: 'Get Involved',
    links: [
      { label: 'Work with Us', href: '/get-involved/work-with-us/' },
      { label: 'Write for Us', href: '/get-involved/write-for-us/' },
      { label: 'Editorial Guidelines', href: '/get-involved/editorial-guidelines/' },
    ],
  },
  { kind: 'cta', label: 'Book a Consultation', href: '/contact/' },
  {
    kind: 'group',
    label: 'Contact',
    links: [
      { label: 'Contact Us', href: '/contact/' },
      { label: 'Press and Media', href: '/contact/press/' },
    ],
  },
];

export const navigationGroups: NavGroup[] = primaryNavigation.filter(
  (item): item is NavGroup => item.kind === 'group',
);

export const consultationLink: NavCallToAction = primaryNavigation.find(
  (item): item is NavCallToAction => item.kind === 'cta',
)!;

export const legalLinks: NavLink[] = [
  { label: 'Privacy', href: '/privacy/' },
  { label: 'Accessibility', href: '/accessibility/' },
];

const normalizePath = (path: string) => path.replace(/\/+$/, '') || '/';

export const isCurrentPath = (currentPath: string, href: string) =>
  normalizePath(currentPath) === normalizePath(href);
