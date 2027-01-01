import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export async function writeExportToUserDestination(filename: string, contents: string): Promise<void> {
  const file = new File(Paths.cache, filename);
  if (!file.exists) file.create();
  file.write(contents);
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('A user-selected destination is required for export');
  }
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Save DashInsight export',
  });
}
