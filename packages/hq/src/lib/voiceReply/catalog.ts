// Stub: Voice reply catalog (original module removed)

export type CuratedVoice = {
  id: string;
  name: string;
  label: string;
  gender: string;
  accent: string;
  preview?: string;
};

/** Empty voice catalog — voice reply feature is disabled. */
export const CURATED_ELEVENLABS_VOICES: CuratedVoice[] = [];
