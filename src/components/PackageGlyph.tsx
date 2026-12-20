import type { CSSProperties } from 'react';
import { Icon, type IconName } from './Icon';

type Category = { icon: IconName; accent: string; test: RegExp };

const CATEGORIES: Category[] = [
  { icon: 'serpent', accent: 'mauve', test: /quickshell|matugen|serpantinum|shelly|noctalia|ags\b|eww\b/i },
  { icon: 'globe', accent: 'sapphire', test: /browser|web|http|firefox|chrom|internet|mail|thunderbird|torrent|chat|discord|telegram|signal|element|matrix|bbs|forum|rss/i },
  { icon: 'terminal', accent: 'green', test: /terminal|shell|cli|console|kitty|alacritty|foot\b|wezterm|tmux|zsh|bash|fish|prompt|tty/i },
  { icon: 'code', accent: 'teal', test: /develop|editor|compiler|python|node|rust|\bgo\b|java|git|code\b|\bide\b|debug|sdk|language|typescript|javascript|lua|ruby|php|dotnet|kotlin|swift/i },
  { icon: 'gamepad', accent: 'peach', test: /game|steam|wine|lutris|emulat|mangohud|proton|gamemode|heroic|retro|dosbox/i },
  { icon: 'music', accent: 'pink', test: /audio|music|sound|player|pipewire|pulse|cava|spotify|mpd|synth|equalizer|lyrics|radio|podcast/i },
  { icon: 'film', accent: 'red', test: /video|film|media|obs|vlc|mpv|kdenlive|ffmpeg|camera|stream|cinema|subtitle|handbrake/i },
  { icon: 'palette', accent: 'pink', test: /image|graphic|paint|draw|photo|gimp|inkscape|blender|krita|font|icon|theme|color|wallpaper|design|svg|pixel/i },
  { icon: 'shield', accent: 'yellow', test: /security|vpn|crypt|password|firewall|privacy|key\b|ssl|tls|gpg|antivirus|tor\b|wireguard|openvpn/i },
  { icon: 'monitor', accent: 'blue', test: /wayland|hypr|niri|sway|desktop|display|window|compositor|\bbar\b|portal|screen|monitor|wlroots|xdg/i },
  { icon: 'database', accent: 'mauve', test: /database|sql|postgres|mysql|redis|mongo|storage|backup|sqlite|mariadb/i },
  { icon: 'wrench', accent: 'peach', test: /system|kernel|driver|firmware|util|tool|config|network|wifi|bluetooth|power|battery|filesystem|disk|mount/i },
  { icon: 'sparkles', accent: 'mauve', test: /theme|rice|customi|dotfile|aesthetic|beautif/i },
];

export function glyphFor(name: string, description = ''): { icon: IconName; accent: string } {
  const haystack = `${name} ${description}`;
  for (const category of CATEGORIES) {
    if (category.test.test(haystack)) return { icon: category.icon, accent: category.accent };
  }
  return { icon: 'package', accent: 'blue' };
}

type PackageGlyphProps = {
  name: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  accent?: string;
  icon?: IconName;
};

export function PackageGlyph({ name, description = '', size = 'md', accent, icon }: PackageGlyphProps) {
  const glyph = glyphFor(name, description);
  const chosenAccent = accent || glyph.accent;
  const chosenIcon = icon || glyph.icon;
  const style = { '--glyph': `var(--${chosenAccent})` } as CSSProperties;
  return (
    <span className={`pkg-glyph pkg-glyph-${size}`} style={style} aria-hidden="true">
      <Icon name={chosenIcon} size={size === 'lg' ? 26 : size === 'sm' ? 15 : 19} strokeWidth={1.8} />
    </span>
  );
}
