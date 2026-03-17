const DEFAULT_THEME = {
  companyName: "TicketSystem",
  logoUrl: "",
  primaryColor: "#6B3FA0",
  secondaryColor: "#FF6B35",
  accentColor: "#FFD700",
  faviconUrl: "",
  tagline: "Tu plataforma de eventos",
  bgDark: "#0D0D0D",
  bgCardDark: "#1A1A1A",
  bgLight: "#FFFFFF",
  bgGray: "#F5F5F5",
  textLight: "#FFFFFF",
  textDark: "#1A1A1A",
  textMuted: "#6B7280",
  border: "#E5E7EB",
};

function applyTheme(theme) {
  const root = document.documentElement;

  root.style.setProperty("--color-primary", theme.primaryColor);
  root.style.setProperty("--color-primary-hover", theme.primaryColor);
  root.style.setProperty("--color-secondary", theme.secondaryColor);
  root.style.setProperty("--color-accent", theme.accentColor);
  root.style.setProperty("--color-bg-dark", theme.bgDark);
  root.style.setProperty("--color-bg-card-dark", theme.bgCardDark);
  root.style.setProperty("--color-bg-light", theme.bgLight);
  root.style.setProperty("--color-bg-gray", theme.bgGray);
  root.style.setProperty("--color-text-light", theme.textLight);
  root.style.setProperty("--color-text-dark", theme.textDark);
  root.style.setProperty("--color-text-muted", theme.textMuted);
  root.style.setProperty("--color-border", theme.border);

  window.__APP_THEME__ = theme;

  if (theme.faviconUrl) {
    let favicon = document.querySelector("link[rel='icon']");

    if (!favicon) {
      favicon = document.createElement("link");
      favicon.setAttribute("rel", "icon");
      document.head.appendChild(favicon);
    }

    favicon.setAttribute("href", theme.faviconUrl);
  }

  if (theme.companyName) {
    document.title = theme.companyName;
  }
}

export async function loadTheme() {
  try {
    const response = await fetch("/api/v1/settings/public", {
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      throw new Error(`Theme request failed with status ${response.status}`);
    }

    const payload = await response.json();
    const theme = {
      ...DEFAULT_THEME,
      companyName: payload.companyName || DEFAULT_THEME.companyName,
      logoUrl: payload.logoUrl || DEFAULT_THEME.logoUrl,
      primaryColor: payload.primaryColor || DEFAULT_THEME.primaryColor,
      secondaryColor: payload.secondaryColor || DEFAULT_THEME.secondaryColor,
      accentColor: payload.accentColor || DEFAULT_THEME.accentColor,
      faviconUrl: payload.faviconUrl || DEFAULT_THEME.faviconUrl,
      tagline: payload.tagline || DEFAULT_THEME.tagline,
    };

    applyTheme(theme);
    return theme;
  } catch (error) {
    applyTheme(DEFAULT_THEME);
    return DEFAULT_THEME;
  }
}

export function getThemeFromCss() {
  const styles = getComputedStyle(document.documentElement);

  return {
    ...(window.__APP_THEME__ || DEFAULT_THEME),
    primaryColor: styles.getPropertyValue("--color-primary").trim() || DEFAULT_THEME.primaryColor,
    secondaryColor: styles.getPropertyValue("--color-secondary").trim() || DEFAULT_THEME.secondaryColor,
    accentColor: styles.getPropertyValue("--color-accent").trim() || DEFAULT_THEME.accentColor,
    bgDark: styles.getPropertyValue("--color-bg-dark").trim() || DEFAULT_THEME.bgDark,
  };
}

export { DEFAULT_THEME };
