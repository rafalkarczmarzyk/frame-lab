import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentType, SVGProps } from 'react';
import {
  ALargeSmall,
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  AlignVerticalJustifyStart,
  Anchor,
  Aperture,
  ArrowDown,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowDownToLine,
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  ArrowUpDown,
  ArrowUpLeft,
  ArrowUpRight,
  ArrowUpToLine,
  Asterisk,
  Blend,
  Bold,
  BrickWall,
  CalendarDays,
  Camera,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  ClipboardPaste,
  Clock,
  Contrast,
  Copy,
  Copyright,
  CornerUpLeft,
  CornerUpRight,
  Crop,
  Dot,
  Download,
  Ellipsis,
  Expand,
  ExternalLink,
  Eye,
  EyeOff,
  FileImage,
  FileSearch,
  Film,
  FlaskConical,
  FlipHorizontal2,
  FlipVertical2,
  Focus,
  FolderOpen,
  Grid2X2,
  Grid3X3,
  GripVertical,
  History,
  Image,
  ImagePlus,
  Images,
  Info,
  Italic,
  Layers,
  LetterSpacing,
  Lightbulb,
  LoaderCircle,
  LockKeyhole,
  Moon,
  Move,
  MoveHorizontal,
  MoveVertical,
  Palette,
  Pencil,
  Pilcrow,
  Pipette,
  Plus,
  Redo2,
  Replace,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  ScrollText,
  SeparatorHorizontal,
  Settings2,
  Shapes,
  ShipWheel,
  SlidersHorizontal,
  SquareRoundCorner,
  Sun,
  Tag,
  Tags,
  Timer,
  Trash2,
  TriangleAlert,
  Type,
  TypeOutline,
  Undo2,
  UnfoldVertical,
  Upload,
  UserRound,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FrameLabLogo } from '../components/brand/frame-lab-logo';
import { GitHubMark } from '../components/brand/github-mark';
import { AlignAuto } from '../components/icons/align-auto';
import { OpacityIcon } from '../components/icons/opacity-icon';
import { PhotoIcon } from '../components/icons/photo-icon';
import { builtinIcons } from '../features/caption/builtin-icons';
import { svgUrl } from '../features/caption/svg-icons';
import frameLabIcon from '../assets/graphics/framelab-brand-icon.png';
import frameLabComposerIcon from '../assets/graphics/framelab-composer-icon.png';
import frameLabMacIcon from '../assets/graphics/framelab-macos-icon.png';

const meta = {
  title: 'Foundations/Icon catalog',
  parameters: {
    docs: {
      description: {
        component:
          'Icons used in FrameLab, documented by their purpose. Lucide and custom artwork are grouped together by the tools where they belong. This is not the full Lucide catalog.',
      },
    },
  },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;
type IconEntry = {
  name: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  usage: string;
};

function icon(name: string, Icon: IconEntry['Icon'], usage: string): IconEntry {
  return { name, Icon, usage };
}

const groups: { title: string; icons: IconEntry[] }[] = [
  {
    title: 'Brand and custom controls',
    icons: [
      icon(
        'FrameLabLogo',
        FrameLabLogo,
        'Identifies FrameLab on the start screen and in About.',
      ),
      icon(
        'GitHubMark',
        GitHubMark,
        'Opens the FrameLab repository from About.',
      ),
      icon(
        'PhotoIcon',
        PhotoIcon,
        'Represents the photo workspace and its empty or compact controls.',
      ),
      icon(
        'AlignAuto',
        AlignAuto,
        'Aligns caption text automatically from its position.',
      ),
      icon(
        'OpacityIcon',
        OpacityIcon,
        'Represents caption blur and its amount.',
      ),
    ],
  },
  {
    title: 'Files, rolls and presets',
    icons: [
      icon(
        'FileImage',
        FileImage,
        'Identifies a single scan in Recent files and opens the single-scan picker.',
      ),
      icon(
        'Images',
        Images,
        'Identifies a multi-frame roll in Recent files and opens the roll project picker.',
      ),
      icon(
        'Film',
        Film,
        'Heads the roll settings in the roll setup workspace.',
      ),
      icon(
        'FolderOpen',
        FolderOpen,
        'Opens a file or folder picker for scans, source locations or settings.',
      ),
      icon(
        'FlaskConical',
        FlaskConical,
        'Heads the film-base calibration controls in roll setup.',
      ),
      icon('FileSearch', FileSearch, 'Reveals the settings file location.'),
      icon('Plus', Plus, 'Adds a roll, photos, captions, layers or effects.'),
      icon('Save', Save, 'Saves a photo, roll, frame edits or preset.'),
      icon('Download', Download, 'Exports a photo, composition or preset.'),
      icon('Upload', Upload, 'Imports a preset.'),
      icon('Pencil', Pencil, 'Renames a preset.'),
      icon('Settings2', Settings2, 'Opens preset options.'),
      icon(
        'Trash2',
        Trash2,
        'Deletes or removes a photo, preset, layer, effect or caption item.',
      ),
      icon(
        'Asterisk',
        Asterisk,
        'Marks a frame with unsaved edits in the film strip.',
      ),
    ],
  },
  {
    title: 'Photo editing',
    icons: [
      icon(
        'Aperture',
        Aperture,
        'Opens vignette controls and represents aperture in caption metadata.',
      ),
      icon(
        'ChartNoAxesColumn',
        ChartNoAxesColumn,
        'Opens photo histogram and analysis.',
      ),
      icon('ClipboardPaste', ClipboardPaste, 'Pastes copied photo settings.'),
      icon('Contrast', Contrast, 'Heads the Input Levels controls.'),
      icon('CornerUpLeft', CornerUpLeft, 'Rotates a frame to the left.'),
      icon('CornerUpRight', CornerUpRight, 'Rotates a frame to the right.'),
      icon('Crop', Crop, 'Opens crop, frame bounds or vignette area controls.'),
      icon('FlipHorizontal2', FlipHorizontal2, 'Flips the frame horizontally.'),
      icon('FlipVertical2', FlipVertical2, 'Flips the frame vertically.'),
      icon('Lightbulb', Lightbulb, 'Represents negative conversion.'),
      icon(
        'Pipette',
        Pipette,
        'Samples an area of the scan for film-base or color correction.',
      ),
      icon('Redo2', Redo2, 'Redoes a photo edit.'),
      icon(
        'RotateCcw',
        RotateCcw,
        'Resets a value or adjustment, or rotates counterclockwise in geometry controls.',
      ),
      icon('RotateCw', RotateCw, 'Rotates clockwise in geometry controls.'),
      icon('ShipWheel', ShipWheel, 'Opens the photo navigator.'),
      icon(
        'Tags',
        Tags,
        'Opens photo export metadata or caption metadata tokens.',
      ),
      icon('Undo2', Undo2, 'Undoes a photo edit.'),
      icon('ZoomIn', ZoomIn, 'Increases photo preview magnification.'),
      icon('ZoomOut', ZoomOut, 'Decreases photo preview magnification.'),
    ],
  },
  {
    title: 'Layout and position',
    icons: [
      icon('Anchor', Anchor, 'Chooses a caption or layer anchor.'),
      icon(
        'AlignVerticalJustifyCenter',
        AlignVerticalJustifyCenter,
        'Centers a caption element vertically.',
      ),
      icon(
        'AlignVerticalJustifyEnd',
        AlignVerticalJustifyEnd,
        'Aligns a caption element to the bottom.',
      ),
      icon(
        'AlignVerticalJustifyStart',
        AlignVerticalJustifyStart,
        'Aligns a caption element to the top.',
      ),
      icon(
        'ArrowDown',
        ArrowDown,
        'Moves a list item down or anchors to the bottom edge.',
      ),
      icon(
        'ArrowDownLeft',
        ArrowDownLeft,
        'Anchors to the bottom-left corner.',
      ),
      icon(
        'ArrowDownRight',
        ArrowDownRight,
        'Anchors to the bottom-right corner.',
      ),
      icon(
        'ArrowDownToLine',
        ArrowDownToLine,
        'Moves a list item to the bottom.',
      ),
      icon('ArrowLeft', ArrowLeft, 'Anchors to the left edge.'),
      icon('ArrowRight', ArrowRight, 'Anchors to the right edge.'),
      icon(
        'ArrowUp',
        ArrowUp,
        'Moves a list item up or anchors to the top edge.',
      ),
      icon('ArrowUpLeft', ArrowUpLeft, 'Anchors to the top-left corner.'),
      icon('ArrowUpRight', ArrowUpRight, 'Anchors to the top-right corner.'),
      icon('ArrowUpToLine', ArrowUpToLine, 'Moves a list item to the top.'),
      icon(
        'BrickWall',
        BrickWall,
        'Represents the frame border as a caption positioning reference.',
      ),
      icon('Dot', Dot, 'Anchors to the center.'),
      icon(
        'Grid2X2',
        Grid2X2,
        'Shows position and layout controls for layers or captions.',
      ),
      icon('Grid3X3', Grid3X3, 'Shows the caption anchor grid.'),
      icon(
        'Layers',
        Layers,
        'Represents composition layers and the focus-stack metadata field.',
      ),
      icon('Move', Move, 'Adjusts the position of a layer or caption.'),
      icon(
        'MoveHorizontal',
        MoveHorizontal,
        'Adjusts horizontal dimensions or spacing of a caption separator.',
      ),
      icon(
        'MoveVertical',
        MoveVertical,
        'Adjusts vertical dimensions or spacing of caption elements.',
      ),
      icon(
        'UnfoldVertical',
        UnfoldVertical,
        'Controls vertical sizing of caption elements.',
      ),
    ],
  },
  {
    title: 'Captions and effects',
    icons: [
      icon('ALargeSmall', ALargeSmall, 'Adjusts caption text size.'),
      icon('AlignCenter', AlignCenter, 'Centers caption text.'),
      icon('AlignLeft', AlignLeft, 'Aligns caption text left.'),
      icon('AlignRight', AlignRight, 'Aligns caption text right.'),
      icon('ArrowDownUp', ArrowDownUp, 'Adjusts caption line height.'),
      icon(
        'ArrowRightLeft',
        ArrowRightLeft,
        'Adjusts the horizontal offset of a caption effect.',
      ),
      icon(
        'ArrowUpDown',
        ArrowUpDown,
        'Adjusts the vertical offset of a caption effect.',
      ),
      icon(
        'Blend',
        Blend,
        'Controls blending for a caption, background or effect.',
      ),
      icon('Bold', Bold, 'Applies bold text.'),
      icon('Expand', Expand, 'Adjusts the spread of a caption effect.'),
      icon('Image', Image, 'Represents an image in a composition.'),
      icon('ImagePlus', ImagePlus, 'Adds an image or graphic to a caption.'),
      icon('Italic', Italic, 'Applies italic text.'),
      icon('LetterSpacing', LetterSpacing, 'Adjusts spacing between letters.'),
      icon('Moon', Moon, 'Represents a shadow effect.'),
      icon('Palette', Palette, 'Opens caption color controls.'),
      icon(
        'Pilcrow',
        Pilcrow,
        'Represents a paragraph or line break in the caption editor.',
      ),
      icon('Replace', Replace, 'Replaces the selected caption item.'),
      icon(
        'Ruler',
        Ruler,
        'Represents dimensions and spacing or the focal length metadata field.',
      ),
      icon(
        'SeparatorHorizontal',
        SeparatorHorizontal,
        'Inserts or identifies a caption separator.',
      ),
      icon('Shapes', Shapes, 'Opens the caption graphics library.'),
      icon(
        'SquareRoundCorner',
        SquareRoundCorner,
        'Adjusts caption background corner radius.',
      ),
      icon('Sun', Sun, 'Represents a glow effect or ISO metadata.'),
      icon('Tag', Tag, 'Identifies a metadata token in a caption.'),
      icon('Type', Type, 'Represents text or typography controls.'),
      icon('TypeOutline', TypeOutline, 'Represents a caption outline effect.'),
    ],
  },
  {
    title: 'Metadata',
    icons: [
      icon('CalendarDays', CalendarDays, 'Capture date.'),
      icon('Camera', Camera, 'Camera metadata or a camera token in a caption.'),
      icon('Clock', Clock, 'Capture time.'),
      icon('Copyright', Copyright, 'Copyright metadata.'),
      icon('Focus', Focus, 'Lens metadata.'),
      icon(
        'SlidersHorizontal',
        SlidersHorizontal,
        'Metadata for capture settings.',
      ),
      icon('Timer', Timer, 'Shutter speed metadata.'),
      icon('UserRound', UserRound, 'Author metadata.'),
    ],
  },
  {
    title: 'Controls, feedback and About',
    icons: [
      icon('Check', Check, 'Marks a selected option or confirms an action.'),
      icon(
        'ChevronDown',
        ChevronDown,
        'Opens a dropdown, expands a section or decreases a numeric value.',
      ),
      icon('ChevronLeft', ChevronLeft, 'Returns from an action submenu.'),
      icon(
        'ChevronRight',
        ChevronRight,
        'Opens a submenu or advances to additional caption controls.',
      ),
      icon('ChevronUp', ChevronUp, 'Increases a numeric value.'),
      icon(
        'CircleAlert',
        CircleAlert,
        'Flags a photo or frame with a problem.',
      ),
      icon(
        'Copy',
        Copy,
        'Copies photo settings or duplicates a list item or preset.',
      ),
      icon('Ellipsis', Ellipsis, 'Opens more actions.'),
      icon('ExternalLink', ExternalLink, 'Opens a project link from About.'),
      icon('Eye', Eye, 'Shows a layer or list item.'),
      icon('EyeOff', EyeOff, 'Hides a layer or list item.'),
      icon('GripVertical', GripVertical, 'Marks a draggable row.'),
      icon('History', History, 'Opens the changelog from About.'),
      icon('Info', Info, 'Marks information or opens details in Settings.'),
      icon(
        'LoaderCircle',
        LoaderCircle,
        'Shows work in progress, such as opening or exporting a photo.',
      ),
      icon(
        'LockKeyhole',
        LockKeyhole,
        'Represents privacy information or a temporarily blocked drop target.',
      ),
      icon('ScrollText', ScrollText, 'Opens licensing information from About.'),
      icon(
        'TriangleAlert',
        TriangleAlert,
        'Marks a warning or a problem with content.',
      ),
      icon(
        'X',
        X,
        'Closes, dismisses or removes an item, including a recent-file entry.',
      ),
    ],
  },
];

const tokenUsage: Record<string, string> = {
  'framelab-logo': 'FrameLab mark for a caption.',
  'framelab-icon': 'FrameLab mark for a caption.',
  macro: 'Macro photography.',
  camera: 'Camera model.',
  aperture: 'Lens aperture.',
  shutter: 'Shutter speed.',
  lens: 'Lens model.',
  'focal-length': 'Lens focal length.',
  iso: 'ISO sensitivity.',
  author: 'Creator or photographer.',
  copyright: 'Copyright information.',
  date: 'Capture date.',
  location: 'Capture location.',
  stack: 'Focus stack.',
};

const appIcons = [
  {
    name: 'FrameLab',
    src: frameLabIcon,
    usage: 'FrameLab app menu and branding.',
  },
  {
    name: 'FrameLab Composer',
    src: frameLabComposerIcon,
    usage: 'Identifies FrameLab Composer.',
  },
  {
    name: 'FrameLab macOS',
    src: frameLabMacIcon,
    usage: 'FrameLab application artwork for macOS.',
  },
];

function ArtworkRows({ entries }: { entries: typeof appIcons }) {
  return (
    <ul className="divide-y rounded-sm border">
      {entries.map(({ name, src, usage }) => (
        <li key={name} className="flex items-center gap-4 p-4">
          <img src={src} alt="" className="size-8 shrink-0 object-contain" />
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold">{name}</p>
            <p className="mt-1 text-xs text-content-secondary">{usage}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

function IconRows({ icons }: { icons: IconEntry[] }) {
  return (
    <ul className="divide-y rounded-sm border">
      {icons.map(({ name, Icon, usage }) => (
        <li key={name} className="flex items-center gap-4 p-4">
          <div
            className={
              name === 'FrameLabLogo'
                ? 'flex w-36 shrink-0 justify-center'
                : 'flex w-8 shrink-0 justify-center'
            }
          >
            <Icon
              width={name === 'FrameLabLogo' ? 132 : 24}
              height={name === 'FrameLabLogo' ? 32 : 24}
              aria-hidden="true"
              focusable="false"
            />
          </div>
          <div className="min-w-0">
            <p className="break-words text-sm font-semibold">{name}</p>
            <p className="mt-1 text-xs text-content-secondary">{usage}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export const Usage: Story = {
  render: () => (
    <div className="max-w-5xl space-y-6">
      <header>
        <h1 className="text-xl font-semibold">Icons in use</h1>
        <p className="mt-2 text-sm text-content-secondary">
          Lucide and custom icons grouped by their tools and applications.
        </p>
      </header>
      <div className="grid items-start gap-6 md:grid-cols-2">
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Application artwork</h2>
          <ArtworkRows entries={appIcons} />
        </section>
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Built-in caption graphics</h2>
          <ArtworkRows
            entries={builtinIcons.map(({ name, svg }) => ({
              name,
              src: svgUrl(svg),
              usage:
                tokenUsage[name] ?? 'Graphic available in the caption library.',
            }))}
          />
        </section>
        {groups.map(({ title, icons }) => (
          <section key={title} aria-label={title} className="space-y-3">
            <h2 className="text-sm font-semibold">{title}</h2>
            <IconRows icons={icons} />
          </section>
        ))}
      </div>
    </div>
  ),
};
