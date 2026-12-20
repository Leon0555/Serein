const { app } = require('electron')
const { mkdirSync } = require('node:fs')
const path = require('node:path')
const { createDesktop } = require('@serein/electron')
const { productName, name } = require('../package.json')
const { features, layout } = require('../project.json')

if (!/^[a-z][a-z0-9-]{0,47}$/.test(name)) throw Error('Expected a stable application slug')
const appId = 'local.desktop.' + name
// Product names and UI language may change. The stable slug owns preferences and the single-instance lock.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const folder = path.join(app.getPath('appData'), appId)
  mkdirSync(folder, { recursive: true })
  app.setPath('userData', folder)
}
const asset = file => path.join(__dirname, '..', 'dist', file)
const icon = asset('app.png')
const presets = { compact: 'compact', split: 'workspace', conversation: 'conversation' }
createDesktop({
  name: productName, appId, icon, html: asset('index.html'),
  size: presets[layout] || 'standard',
  features: { settings: features.settings, commands: features.commands, tray: features.tray && features.settings },
  trayIcons: { light: icon, dark: icon },
})
