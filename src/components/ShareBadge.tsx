import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { AppText } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { brandLogo } from '@/brands/logos';
import { useTheme } from '@/theme/ThemeProvider';
import { TINT_ORDER, fonts } from '@/theme/themes';
import { logoTile, monogram, nameHash } from '@/utils/shares';

interface ShareBadgeProps {
  name: string;
  /** A logo key (`@/brands/logos`); null or unknown: the name's first letter. */
  logo: string | null;
  /** Edge length in pt, like `CategoryBadge` (38 in lists). */
  size?: number;
  dimmed?: boolean;
}

/**
 * A shared subscription's badge (0.11.0, §7.5): the service's logo in its own colour on a neutral tile (never
 * recoloured, never in a TangTu tint), or the name's first letter on a tint picked from the name. Decorative for
 * screen readers: the row says the name.
 */
export function ShareBadge({ name, logo, size = 38, dimmed }: ShareBadgeProps) {
  const { theme } = useTheme();
  const brand = brandLogo(logo);
  // Nothing typed yet (the editor): a neutral glyph rather than a "?".
  const blank = !brand && name.trim() === '';
  const tint = theme.tints[TINT_ORDER[nameHash(name, TINT_ORDER.length)]];
  const glyph = Math.round(size * 0.55);
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: size,
        height: size,
        borderRadius: Math.round((size * 12) / 38),
        alignItems: 'center',
        justifyContent: 'center',
        // A logo keeps its own colour: when that doesn't read on the theme's tile (a black logo in the dark theme), the tile changes.
        backgroundColor: brand ? logoTile(brand.hex, theme.colors.track) : blank ? theme.colors.track : tint.fill,
        opacity: dimmed ? 0.55 : 1,
      }}
    >
      {brand ? (
        <Svg width={glyph} height={glyph} viewBox="0 0 24 24">
          <Path d={brand.path} fill={brand.hex} />
        </Svg>
      ) : blank ? (
        <Icon name="people-outline" size={Math.round(size * 0.5)} color={theme.colors.textMuted} />
      ) : (
        <AppText style={{ fontFamily: fonts.extrabold, fontSize: Math.round(size * 0.45), lineHeight: Math.round(size * 0.55), color: tint.ink }}>
          {monogram(name)}
        </AppText>
      )}
    </View>
  );
}
