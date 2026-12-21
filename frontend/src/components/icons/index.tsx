// The app's icon set: animated Hugeicons (hugeicons-animated.com, added from
// the @hugeicons-animated shadcn registry into ./animated). Every icon is
// exported under the name the screens already use, so a screen imports from
// here and never from an icon package directly.
//
// Each icon plays its animation when the control it sits in (button, link,
// tab, menu item, option, label) is hovered or keyboard-focused; reduced
// motion turns that off (the icons check it themselves).
import * as React from 'react';
import { cn } from '../../lib/utils';
import type { AnimatedIconHandle } from './animated/use-icon-animation';
import { Alert02Icon } from './animated/alert-02';
import { ArrowDown02Icon } from './animated/arrow-down-02';
import { ArrowDownLeft01Icon } from './animated/arrow-down-left-01';
import { ArrowLeft02Icon } from './animated/arrow-left-02';
import { ArrowReloadHorizontalIcon } from './animated/arrow-reload-horizontal';
import { ArrowRight02Icon } from './animated/arrow-right-02';
import { ArrowUp02Icon } from './animated/arrow-up-02';
import { Bookmark01Icon } from './animated/bookmark-01';
import { Bookmark02Icon } from './animated/bookmark-02';
import { Calendar03Icon } from './animated/calendar-03';
import { Cancel01Icon } from './animated/cancel-01';
import { CancelCircleIcon } from './animated/cancel-circle';
import { ChartIncreaseIcon } from './animated/chart-increase';
import { CheckmarkCircle02Icon } from './animated/checkmark-circle-02';
import { CheckmarkSquare02Icon } from './animated/checkmark-square-02';
import { ChevronDownIcon } from './animated/chevron-down';
import { ChevronLeftIcon } from './animated/chevron-left';
import { ChevronRightIcon } from './animated/chevron-right';
import { Copy01Icon } from './animated/copy-01';
import { DashboardSquare01Icon } from './animated/dashboard-square-01';
import { DatabaseIcon } from './animated/database';
import { Delete02Icon } from './animated/delete-02';
import { Delete03Icon } from './animated/delete-03';
import { Download01Icon } from './animated/download-01';
import { Edit02Icon } from './animated/edit-02';
import { ExternalLinkIcon } from './animated/external-link';
import { File01Icon } from './animated/file-01';
import { FileAddIcon } from './animated/file-add';
import { FileSearchIcon } from './animated/file-search';
import { FilterIcon } from './animated/filter';
import { Folder01Icon } from './animated/folder-01';
import { FolderAddIcon } from './animated/folder-add';
import { FolderOpenIcon } from './animated/folder-open';
import { FullScreenIcon } from './animated/full-screen';
import { GridViewIcon } from './animated/grid-view';
import { HistoryIcon } from './animated/history';
import { Home01Icon } from './animated/home-01';
import { InformationCircleIcon } from './animated/information-circle';
import { Key01Icon } from './animated/key-01';
import { Layers01Icon } from './animated/layers-01';
import { Link01Icon } from './animated/link-01';
import { LockIcon } from './animated/lock';
import { Logout01Icon } from './animated/logout-01';
import { MaximizeScreenIcon } from './animated/maximize-screen';
import { MinusSignCircleIcon } from './animated/minus-sign-circle';
import { Moon02Icon } from './animated/moon-02';
import { MoreHorizontalIcon } from './animated/more-horizontal';
import { PaintBrush02Icon } from './animated/paint-brush-02';
import { PauseIcon } from './animated/pause';
import { PlayIcon } from './animated/play';
import { PlusSignIcon } from './animated/plus-sign';
import { RefreshIcon } from './animated/refresh';
import { Search01Icon } from './animated/search-01';
import { Search02Icon } from './animated/search-02';
import { SentIcon } from './animated/sent';
import { Settings01Icon } from './animated/settings-01';
import { Shield02Icon } from './animated/shield-02';
import { SortByDown01Icon } from './animated/sort-by-down-01';
import { SquareLock01Icon } from './animated/square-lock-01';
import { Sun03Icon } from './animated/sun-03';
import { Target01Icon } from './animated/target-01';
import { Tick02Icon } from './animated/tick-02';
import { Undo02Icon } from './animated/undo-02';
import { Upload01Icon } from './animated/upload-01';
import { UserIcon } from './animated/user';
import { UserAdd01Icon } from './animated/user-add-01';
import { UserGroupIcon } from './animated/user-group';
import { UserMultiple02Icon } from './animated/user-multiple-02';
import { ViewIcon } from './animated/view';
import { ViewOffIcon } from './animated/view-off';
import { ZoomInAreaIcon } from './animated/zoom-in-area';
import { ZoomOutAreaIcon } from './animated/zoom-out-area';

export type IconProps = React.HTMLAttributes<HTMLSpanElement> & { size?: number };
export type IconComponent = React.ForwardRefExoticComponent<IconProps & React.RefAttributes<HTMLSpanElement>>;

type AnimatedComponent = React.ForwardRefExoticComponent<
  React.HTMLAttributes<HTMLDivElement> & { size?: number } & React.RefAttributes<AnimatedIconHandle>
>;

const TRIGGER = 'button, a, label, summary, [role="menuitem"], [role="tab"], [role="option"], [role="button"], [data-icon-trigger]';
// An icon outside any control animates with the nearest element or section
// that holds it (a list row, table row, alert, status block or card), so
// hovering or clicking that section plays its icon.
const SECTION = 'li, tr, [role="row"], [role="alert"], [role="status"], [role="group"], dl > div, .surface, section, article';
// A width/height/size utility in className means "fill this box".
const SIZED = /(^|\s)(!?)(size|h|w)-/;

// Visual enlargement applied to every icon (user asked for bigger icons).
const ICON_SCALE = 1.2;

const kebab = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

function animatedIcon(Animated: AnimatedComponent, name: string): IconComponent {
  const Icon = React.forwardRef<HTMLSpanElement, IconProps>(({ className, style, size, ...rest }, ref) => {
    const host = React.useRef<HTMLSpanElement | null>(null);
    const handle = React.useRef<AnimatedIconHandle | null>(null);

    React.useEffect(() => {
      const el = host.current;
      if (!el) return;
      const target =
        (el.parentElement?.closest(TRIGGER) as HTMLElement | null) ??
        (el.parentElement?.closest(SECTION) as HTMLElement | null) ??
        el;
      const start = () => handle.current?.startAnimation();
      const stop = () => handle.current?.stopAnimation();
      // A click (or tap) replays the animation from the start.
      const replay = () => {
        stop();
        requestAnimationFrame(start);
      };
      const onFocus = (e: FocusEvent) => {
        if ((e.target as HTMLElement | null)?.matches?.(':focus-visible')) start();
      };
      target.addEventListener('mouseenter', start);
      target.addEventListener('mouseleave', stop);
      target.addEventListener('focusin', onFocus);
      target.addEventListener('focusout', stop);
      target.addEventListener('click', replay);
      return () => {
        target.removeEventListener('click', replay);
        target.removeEventListener('mouseenter', start);
        target.removeEventListener('mouseleave', stop);
        target.removeEventListener('focusin', onFocus);
        target.removeEventListener('focusout', stop);
      };
    }, []);

    const setRef = (node: HTMLSpanElement | null) => {
      host.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    };

    const fill = size != null || SIZED.test(className ?? '');
    return (
      <span
        ref={setRef}
        aria-hidden={rest['aria-label'] ? undefined : true}
        {...rest}
        className={cn(
          'inline-flex shrink-0 items-center justify-center leading-none',
          `icon-${kebab(name)}`,
          fill && '[&>div>*]:size-full [&>div]:size-full [&_svg]:size-full',
          className,
        )}
        style={size != null ? { width: size, height: size, ...style } : style}
      >
        {/* Hugeicons draw at 1.5px on a 24 grid and read smaller than their box;
            scaling the wrapper (never animated itself) enlarges every icon
            without changing layout. */}
        <Animated ref={handle} size={24} className="inline-flex" style={{ transform: `scale(${ICON_SCALE})` }} />
      </span>
    );
  });
  Icon.displayName = name;
  return Icon;
}

export const ArrowDown = animatedIcon(ArrowDown02Icon, 'ArrowDown');
export const ArrowLeft = animatedIcon(ArrowLeft02Icon, 'ArrowLeft');
export const ArrowRight = animatedIcon(ArrowRight02Icon, 'ArrowRight');
export const ArrowUp = animatedIcon(ArrowUp02Icon, 'ArrowUp');
export const ArrowUpDown = animatedIcon(SortByDown01Icon, 'ArrowUpDown');
export const BookOpen = animatedIcon(Bookmark01Icon, 'BookOpen');
export const BookText = animatedIcon(Bookmark02Icon, 'BookText');
export const Building2 = animatedIcon(UserMultiple02Icon, 'Building2');
export const CalendarDays = animatedIcon(Calendar03Icon, 'CalendarDays');
export const ChartPie = animatedIcon(DashboardSquare01Icon, 'ChartPie');
export const Check = animatedIcon(Tick02Icon, 'Check');
export const ChevronDown = animatedIcon(ChevronDownIcon, 'ChevronDown');
export const ChevronLeft = animatedIcon(ChevronLeftIcon, 'ChevronLeft');
export const ChevronRight = animatedIcon(ChevronRightIcon, 'ChevronRight');
export const Circle = animatedIcon(MinusSignCircleIcon, 'Circle');
export const CircleCheck = animatedIcon(CheckmarkCircle02Icon, 'CircleCheck');
export const CircleX = animatedIcon(CancelCircleIcon, 'CircleX');
export const Copy = animatedIcon(Copy01Icon, 'Copy');
export const CornerDownLeft = animatedIcon(ArrowDownLeft01Icon, 'CornerDownLeft');
export const DatabaseBackup = animatedIcon(DatabaseIcon, 'DatabaseBackup');
export const Download = animatedIcon(Download01Icon, 'Download');
export const Ellipsis = animatedIcon(MoreHorizontalIcon, 'Ellipsis');
export const Eraser = animatedIcon(Delete03Icon, 'Eraser');
export const ExternalLink = animatedIcon(ExternalLinkIcon, 'ExternalLink');
export const Eye = animatedIcon(ViewIcon, 'Eye');
export const EyeOff = animatedIcon(ViewOffIcon, 'EyeOff');
export const FilePlus2 = animatedIcon(FileAddIcon, 'FilePlus2');
export const FileText = animatedIcon(File01Icon, 'FileText');
export const Filter = animatedIcon(FilterIcon, 'Filter');
export const Fingerprint = animatedIcon(SquareLock01Icon, 'Fingerprint');
export const Folder = animatedIcon(Folder01Icon, 'Folder');
export const FolderOpen = animatedIcon(FolderOpenIcon, 'FolderOpen');
export const FolderPlus = animatedIcon(FolderAddIcon, 'FolderPlus');
export const FolderSearch = animatedIcon(FileSearchIcon, 'FolderSearch');
export const Grid3x3 = animatedIcon(GridViewIcon, 'Grid3x3');
export const History = animatedIcon(HistoryIcon, 'History');
export const Home = animatedIcon(Home01Icon, 'Home');
export const Info = animatedIcon(InformationCircleIcon, 'Info');
export const KeyRound = animatedIcon(Key01Icon, 'KeyRound');
export const Layers = animatedIcon(Layers01Icon, 'Layers');
export const Link2 = animatedIcon(Link01Icon, 'Link2');
export const ListChecks = animatedIcon(CheckmarkSquare02Icon, 'ListChecks');
export const Lock = animatedIcon(LockIcon, 'Lock');
export const LogOut = animatedIcon(Logout01Icon, 'LogOut');
export const Maximize2 = animatedIcon(MaximizeScreenIcon, 'Maximize2');
export const Moon = animatedIcon(Moon02Icon, 'Moon');
export const MoreHorizontal = animatedIcon(MoreHorizontalIcon, 'MoreHorizontal');
export const MoveHorizontal = animatedIcon(FullScreenIcon, 'MoveHorizontal');
export const Pencil = animatedIcon(Edit02Icon, 'Pencil');
export const Play = animatedIcon(PlayIcon, 'Play');
export const Plus = animatedIcon(PlusSignIcon, 'Plus');
export const Radar = animatedIcon(Target01Icon, 'Radar');
export const RectangleHorizontal = animatedIcon(PaintBrush02Icon, 'RectangleHorizontal');
export const RefreshCcw = animatedIcon(ArrowReloadHorizontalIcon, 'RefreshCcw');
export const RefreshCw = animatedIcon(RefreshIcon, 'RefreshCw');
export const ScanSearch = animatedIcon(Search02Icon, 'ScanSearch');
export const Search = animatedIcon(Search01Icon, 'Search');
export const Send = animatedIcon(SentIcon, 'Send');
export const Settings = animatedIcon(Settings01Icon, 'Settings');
export const Shield = animatedIcon(Shield02Icon, 'Shield');
export const ShieldCheck = animatedIcon(Shield02Icon, 'ShieldCheck');
export const Square = animatedIcon(PauseIcon, 'Square');
export const Sun = animatedIcon(Sun03Icon, 'Sun');
export const Trash2 = animatedIcon(Delete02Icon, 'Trash2');
export const TrendingUp = animatedIcon(ChartIncreaseIcon, 'TrendingUp');
export const TriangleAlert = animatedIcon(Alert02Icon, 'TriangleAlert');
export const Undo2 = animatedIcon(Undo02Icon, 'Undo2');
export const Upload = animatedIcon(Upload01Icon, 'Upload');
export const UserPlus = animatedIcon(UserAdd01Icon, 'UserPlus');
export const UserRound = animatedIcon(UserIcon, 'UserRound');
export const Users = animatedIcon(UserGroupIcon, 'Users');
export const X = animatedIcon(Cancel01Icon, 'X');
export const ZoomIn = animatedIcon(ZoomInAreaIcon, 'ZoomIn');
export const ZoomOut = animatedIcon(ZoomOutAreaIcon, 'ZoomOut');
