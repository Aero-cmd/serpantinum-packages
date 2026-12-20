/// <reference types="vite/client" />

interface PackagesAppBridge {
  isElectron: boolean;
  close: () => void;
}

interface Window {
  packagesApp?: PackagesAppBridge;
}
