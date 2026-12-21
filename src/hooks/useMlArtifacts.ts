import { useEffect, useState } from 'react';
import {
  getMlArtifactState,
  loadMlArtifacts,
  subscribeMlArtifacts,
  type MlArtifactState,
} from '../services/providers/mlProvider';

export function useMlArtifacts(): MlArtifactState {
  const [state, setState] = useState<MlArtifactState>(() => getMlArtifactState());

  useEffect(() => {
    const unsub = subscribeMlArtifacts(setState);
    void loadMlArtifacts();
    return unsub;
  }, []);

  return state;
}
