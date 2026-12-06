import { getRuntimeConfig } from './runtime'

// 默认远程配置选项
export const DEFAULT_REMOTE_CONFIGS = [
  {
    label: "内置通用模板 (local://)",
    options: [
      {
        label: "Mihomo 通用模板（TUN + Fake-IP + MRS）",
        value: "local://mihomo-universal.yaml",
        targets: ["mihomo", "clash", "stash"]
      },
      {
        label: "sing-box 1.14 通用模板（TUN + Fake-IP + SRS）",
        value: "local://singbox-universal.json",
        targets: ["singbox"]
      }
    ]
  },
  {
    label: "universal",
    options: [
      {
        label: "No-Urltest",
        value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/universal/no-urltest.ini"
      },
      {
        label: "Urltest",
        value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/universal/urltest.ini"
      }
    ]
  },
  {
    label: "customized",
    options: [
      { label: "Maying", value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/customized/maying.ini" },
      { label: "Ytoo", value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/customized/ytoo.ini" },
      { label: "FlowerCloud", value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/customized/flowercloud.ini" },
      { label: "Nexitally", value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/customized/nexitally.ini" },
      { label: "SoCloud", value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/customized/socloud.ini" },
      { label: "ARK", value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/customized/ark.ini" },
      { label: "ssrCloud", value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/customized/ssrcloud.ini" }
    ]
  },
  {
    label: "Special",
    options: [
      { label: "NeteaseUnblock(仅规则，No-Urltest)", value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/special/netease.ini" },
      { label: "Basic(仅GEOIP CN + Final)", value: "https://cdn.jsdelivr.net/gh/SleepyHeeead/subconverter-config@master/remote-config/special/basic.ini" }
    ]
  }
];

const BUILTIN_TEMPLATE_TARGETS = {
  'local://mihomo-universal.yaml': ['mihomo', 'clash', 'stash'],
  'local://singbox-universal.json': ['singbox']
}

const AUTO_DEFAULT_REMOTE_CONFIGS = {
  mihomo: 'local://mihomo-universal.yaml',
  singbox: 'local://singbox-universal.json'
}

export function getOptionTargets(item) {
  if (Array.isArray(item?.targets) && item.targets.length > 0) {
    return item.targets
  }
  return BUILTIN_TEMPLATE_TARGETS[item?.value] || null
}

/**
 * 为指定客户端返回默认推荐的远程配置值（仅当列表中存在匹配项时返回）
 */
export function getDefaultRemoteConfigForTarget(target, remoteConfigGroups = REMOTE_CONFIGS) {
  const preferredValue = AUTO_DEFAULT_REMOTE_CONFIGS[target]
  if (!preferredValue) return ''
  for (const group of remoteConfigGroups || []) {
    const exact = (group.options || []).find(item => item.value === preferredValue)
    if (exact) return exact.value
  }
  for (const group of remoteConfigGroups || []) {
    const matched = (group.options || []).find(item => {
      const targets = getOptionTargets(item)
      return targets && targets.includes(target)
    })
    if (matched) return matched.value
  }
  return ''
}

/**
 * 解析环境变量传入的远程配置列表，支持分组格式或扁平选项数组；无效或为空时回退默认配置。
 */
export function parseRemoteConfigs(rawValue, fallback = DEFAULT_REMOTE_CONFIGS) {
  if (typeof rawValue !== 'string' || !rawValue.trim()) {
    return fallback
  }
  try {
    const parsed = JSON.parse(rawValue)
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return fallback
    }
    if (parsed.every(item => item && typeof item.label === 'string' && Array.isArray(item.options))) {
      return parsed
    }
    const flatOptions = parsed.filter(item => item && typeof item.label === 'string' && typeof item.value === 'string')
    if (flatOptions.length > 0) {
      return [{ label: 'Custom', options: flatOptions }]
    }
  } catch {
    return fallback
  }
  return fallback
}

export const REMOTE_CONFIGS = parseRemoteConfigs(
  getRuntimeConfig('VITE_REMOTE_CONFIGS', import.meta.env.VITE_REMOTE_CONFIGS)
)
