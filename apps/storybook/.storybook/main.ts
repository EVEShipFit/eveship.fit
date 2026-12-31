import type { StorybookConfig } from "@storybook/react-vite";

const config: StorybookConfig = {
  stories: [
    { directory: "../src", titlePrefix: "react" },
    { directory: "../../../packages/ui-ingame/src", titlePrefix: "ui-ingame" },
  ],
  staticDirs: [
    { from: "../node_modules/@eveshipfit/images/dist/images", to: "/images" },
    { from: "../node_modules/@eveshipfit/hologram/dist/hologram", to: "/hologram" },
  ],
  addons: ["@storybook/addon-vitest"],
  framework: "@storybook/react-vite",
  core: { disableTelemetry: true },
};

export default config;
