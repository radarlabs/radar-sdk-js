import type { RadarPluginContext } from 'radar-sdk-js';

/**
 * Check location access and request permission when undetermined.
 * Returns false when access is denied or the request is cancelled.
 */
export async function requestAccess(navigator: RadarPluginContext['Navigator'], signal: AbortSignal): Promise<boolean> {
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
