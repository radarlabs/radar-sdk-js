import type { RadarPluginContext } from 'radar-sdk-js';

/**
 * Only an explicit confirmation or retry may trigger a native request.
 * Returns false when access is denied or the request is cancelled.
 */
export async function requestAccess(
  navigator: RadarPluginContext['Navigator'],
  signal: AbortSignal,
  mode: 'initial' | 'confirmed',
): Promise<boolean | 'primer'> {
  const status = await navigator.getPermissionStatus();

  if (signal.aborted) {
    return false;
  }

  switch (status) {
    case 'GRANTED_FOREGROUND':
      return true;

    case 'DENIED':
      return false;

    case 'NOT_DETERMINED':
      if (mode === 'initial') return 'primer';
      try {
        await navigator.getCurrentPosition({ forceFresh: true });
        return !signal.aborted;
      } catch (error) {
        if (error instanceof Error && 'status' in error && error.status === 'ERROR_PERMISSIONS') {
          return false;
        }

        throw error;
      }
  }
}
