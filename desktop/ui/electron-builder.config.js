const productName = process.platform === "win32" ? "OvpnPlus" : "OVPNPlus";

module.exports = {
  productName,
  extraMetadata: { productName },
  files: [
    "!**/.vscode/*",
    "!src/*",
    "!**/buildHooks/*",
    "!**/public/*",
    "!**/References/*",
    "!**/extraResources/*",
    "!{index.html,membership.html,pre_build.js}",
    "!electron-builder.config.{js,ts,mjs,cjs}",
    "!electron.vite.config.{js,ts,mjs,cjs}",
    "!{.eslintignore,.eslintrc.cjs,.prettierignore,.prettierrc.yaml,dev-app-update.yml,CHANGELOG.md,README.md}",
    "!{.env,.env.*,.npmrc,pnpm-lock.yaml}",
  ],
  
  afterPack: "buildHooks/afterPack.js",

  mac: {
    appId: "com.ovpnplus.desktop",
    identity: null,
    minimumSystemVersion: "14.0",
    target: "dir",
    icon: "buildResources/appicons/icon.icns",
    extendInfo: {
      LSUIElement: 1,
      NSLocationUsageDescription: "OVPNPlus requires location access to correctly detect WIFI network info",
      NSLocationAlwaysAndWhenInUseUsageDescription: "OVPNPlus requires location access to correctly detect WIFI network info",
    },
  },
  win: {
    target: "dir",
    icon: "buildResources/appicons/icon.ico",
  },
  linux: {
    appId: "com.ovpnplus.desktop",
    executableName: "ovpnplus",
    target: "dir",
    icon: "buildResources/appicons/icons",
    category: "Network",
  },
  snap: {
    confinement: "strict",
    autoStart: true,
    plugs: [
      "default",
      {
        port: {
          interface: "content",
          content: "file",
          target: "$SNAP_COMMON/opt/ovpnplus/mutable",
        },
      },
    ],
  },
  extraResources: [
    {
      from: "extraResources",
      filter: ["**/*"],
    },
  ],
};
