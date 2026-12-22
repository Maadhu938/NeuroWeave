import type { SVGProps } from 'react';

// Framework7 Icons 5.0.5. See public/framework7-icons-LICENSE.txt.
type Props = SVGProps<SVGSVGElement> & { size?: number | string };
function symbol(id: string) {
  return function SymbolIcon({ size = 20, ...props }: Props) {
    return (
      <svg width={size} height={size} viewBox="0 0 56 56" fill="currentColor" aria-hidden="true" {...props}>
        <use href={`/symbols.svg#${id}`} />
      </svg>
    );
  };
}

export type SymbolIcon = ReturnType<typeof symbol>;
function outline(path: string) {
  return function Icon({ size = 20, ...props }: Props) {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d={path} />
    </svg>;
  };
}

export const Brain = outline('M12 5a3 3 0 0 0-6 0v1a4 4 0 0 0-2 7 4 4 0 0 0 2 6 3.2 3.2 0 0 0 6-1.5V5a3 3 0 0 1 6 0v1a4 4 0 0 1 2 7 4 4 0 0 1-2 6 3.2 3.2 0 0 1-6-1.5M6 6q0 2 2 2m10-2q0 2-2 2M6 15q0-3 3-3m9 3q0-3-3-3');
export const Flame = outline('M12 2c1 6-6 7-4 12-2-1-2-3-2-4-6 10 7 16 13 8 4-6-2-13-7-16ZM10 21q-2-3 3-7 4 5 1 7');
export const Coverage = outline('M10 3a9 9 0 1 0 11 11H10ZM14 2v8h8a9 9 0 0 0-8-8Z');
export const BrainCircuit = Brain;
export const LayoutDashboard = outline('M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z');
export const Network = outline('M15 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 18a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm14 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM10.5 8l-4 7m7-7 4 7M8 18h8');
export const Upload = symbol('square_arrow_up');
export const UploadCloud = symbol('cloud_upload');
export const BarChart3 = symbol('chart_bar');
export const Calendar = symbol('calendar');
export const CalendarDays = symbol('calendar');
export const CalendarCheck = symbol('calendar_today');
export const MessageSquare = symbol('bubble_left');
export const MessageCircleQuestion = outline('M21 11a9 9 0 0 1-13 8l-5 2 1-5a9 9 0 1 1 17-5ZM9.5 9a2.5 2.5 0 1 1 4 2q-1.5 1-1.5 2M12 16h.01');
export const Settings = symbol('gear_alt');
export const LogOut = symbol('arrow_right_square');
export const Menu = symbol('bars');
export const Search = symbol('search');
export const Bell = symbol('bell');
export const Sparkles = symbol('wand_stars');
export const ArrowRight = symbol('arrow_right');
export const ArrowLeft = symbol('arrow_left');
export const Check = symbol('checkmark');
export const Loader2 = symbol('arrow_2_circlepath');
export const Rocket = symbol('paperplane');
export const Clock = symbol('clock');
export const Target = symbol('scope');
export const Zap = symbol('bolt_fill');
export const BookOpen = symbol('book');
export const BookOpenCheck = outline('M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14M14.5 12l2 2 3.5-4');
export const CheckCircle2 = symbol('checkmark_circle_fill');
export const XCircle = symbol('xmark_circle');
export const AlertTriangle = symbol('exclamationmark_triangle');
export const Info = symbol('info_circle');
export const User = symbol('person_crop_circle');
export const Mail = symbol('envelope');
export const Lock = symbol('lock');
export const Eye = symbol('eye');
export const Sun = symbol('sun_max_fill');
export const Moon = symbol('moon_fill');
export const Monitor = symbol('desktopcomputer');
export const Download = symbol('arrow_down_to_line');
export const AlertCircle = symbol('exclamationmark_circle');
export const Compass = symbol('compass');
export const Home = symbol('house');
export const Shield = symbol('shield');
export const Database = symbol('layers');
export const FileText = symbol('doc_text');
export const Link2 = symbol('link');
export const X = symbol('xmark');
export const RefreshCw = symbol('arrow_clockwise');
export const Maximize2 = symbol('arrow_up_left_arrow_down_right');
export const Minimize2 = symbol('arrow_down_right_arrow_up_left');
export const Trash2 = symbol('trash');
export const Send = symbol('paperplane_fill');
export const TrendingUp = outline('M2 18l7-7 4 4 9-10m-7 0h7v7');
export const TrendingDown = outline('M2 6l7 7 4-4 9 10m-7 0h7v-7');
export const CheckCircle = symbol('checkmark_circle');
export const ChevronUp = symbol('chevron_up');
export const ChevronDown = symbol('chevron_down');
export const HelpCircle = symbol('question_circle');
export const Lightbulb = symbol('lightbulb');
export const Plus = symbol('plus');
export const Minus = symbol('minus');
