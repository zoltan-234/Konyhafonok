import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { handleBack } from './back'

/** Androidon a vissza gomb előbb a nyitott ablakot zárja, különben háttérbe teszi az appot. */
export function setupNative(): void {
  if (!Capacitor.isNativePlatform()) return
  void App.addListener('backButton', () => {
    if (!handleBack()) void App.minimizeApp()
  })
}
