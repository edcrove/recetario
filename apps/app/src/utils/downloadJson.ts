import { Platform, Share } from 'react-native'

/**
 * Hands a JSON document to the user: a file download on web (the installed
 * app), the share sheet on native so it can go to Drive, mail or Files.
 */
export async function downloadJson(filename: string, data: unknown): Promise<void> {
  const text = JSON.stringify(data, null, 2)
  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
    return
  }
  await Share.share({ title: filename, message: text })
}
