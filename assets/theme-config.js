// Shared Tailwind theme for every page on this site.
// Loaded via <script src=".../assets/theme-config.js"></script> right after the
// Tailwind CDN <script> tag. Keep this file identical everywhere so every page
// generates the exact same utility classes (bg-surface, text-primary, etc.).
tailwind.config = {
    darkMode: "class",
    theme: {
        extend: {
            // Neubrutalism palette: flat primaries on paper, black outlines.
            // Fill colours (yellow, red, blue, green, orange) always carry black text;
            // text-only tokens (secondary, tertiary, error) use darker shades so they pass WCAG AA.
            "colors": {
                "background": "#FFFBEB",
                "on-background": "#000000",
                "surface": "#FFFBEB",
                "surface-dim": "#FFFBEB",
                "surface-bright": "#FFFFFF",
                "surface-container-lowest": "#FFFFFF",
                "surface-container-low": "#FFFFFF",
                "surface-container": "#FFFFFF",
                "surface-container-high": "#FFFFFF",
                "surface-container-highest": "#FFEB3B",
                "surface-variant": "#FFEB3B",
                "surface-tint": "#000000",
                "on-surface": "#000000",
                "on-surface-variant": "#1F1F1F",
                "inverse-surface": "#000000",
                "inverse-on-surface": "#FFFFFF",
                "outline": "#000000",
                "outline-variant": "#000000",

                "primary": "#000000",
                "on-primary": "#FFFFFF",
                "primary-container": "#FFEB3B",
                "on-primary-container": "#000000",
                "primary-fixed": "#000000",
                "primary-fixed-dim": "#000000",
                "on-primary-fixed": "#FFFFFF",
                "on-primary-fixed-variant": "#000000",
                "inverse-primary": "#2196F3",

                "secondary": "#1B5E20",
                "on-secondary": "#FFFFFF",
                "secondary-container": "#4CAF50",
                "on-secondary-container": "#000000",
                "secondary-fixed": "#4CAF50",
                "secondary-fixed-dim": "#1B5E20",
                "on-secondary-fixed": "#000000",
                "on-secondary-fixed-variant": "#000000",

                "tertiary": "#A84300",
                "on-tertiary": "#FFFFFF",
                "tertiary-container": "#FF9800",
                "on-tertiary-container": "#000000",
                "tertiary-fixed": "#FF9800",
                "tertiary-fixed-dim": "#A84300",
                "on-tertiary-fixed": "#000000",
                "on-tertiary-fixed-variant": "#000000",

                "error": "#B3261E",
                "on-error": "#FFFFFF",
                "error-container": "#FF5252",
                "on-error-container": "#000000",

                "nb-yellow": "#FFEB3B",
                "nb-red": "#FF5252",
                "nb-blue": "#2196F3",
                "nb-green": "#4CAF50",
                "nb-orange": "#FF9800",
                "nb-paper": "#FFFBEB"
            },
            "borderRadius": { "DEFAULT": "0", "sm": "0", "md": "0", "lg": "0", "xl": "0", "2xl": "0", "3xl": "0", "full": "0" },
            "spacing": { "gutter": "24px", "container-max": "1280px", "margin-sm": "16px", "margin-lg": "80px", "margin-md": "40px", "base": "4px" },
            "fontFamily": { "headline-lg": ["Space Grotesk", "system-ui", "sans-serif"], "label-sm": ["JetBrains Mono", "ui-monospace", "monospace"], "display-lg": ["Space Grotesk", "system-ui", "sans-serif"], "body-md": ["Space Grotesk", "system-ui", "sans-serif"], "headline-lg-mobile": ["Space Grotesk", "system-ui", "sans-serif"] },
            "fontSize": {
                "headline-lg": ["32px", { "lineHeight": "1.1", "letterSpacing": "-0.02em", "fontWeight": "700" }],
                "label-sm": ["12px", { "lineHeight": "1", "letterSpacing": "0.05em", "fontWeight": "500" }],
                "display-lg": ["56px", { "lineHeight": "1.05", "letterSpacing": "-0.03em", "fontWeight": "700" }],
                "body-md": ["16px", { "lineHeight": "1.6", "fontWeight": "400" }],
                "headline-lg-mobile": ["24px", { "lineHeight": "1.1", "fontWeight": "700" }]
            }
        }
    }
}
