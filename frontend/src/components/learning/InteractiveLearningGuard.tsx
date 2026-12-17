import React, { useState, useEffect, useRef } from 'react';
import { getUserAiKey, UserAiKeyStatus } from '../../services/aiKeyApi';
import { AiKeyModal } from './AiKeyModal';

interface InteractiveLearningGuardProps {
  children: React.ReactNode;
  featureName?: string;
  contextSubtitle?: string;
  onKeyStatusLoaded?: (status: UserAiKeyStatus) => void;
}

export const InteractiveLearningGuard: React.FC<InteractiveLearningGuardProps> = ({
  children,
  featureName = 'Interactive Learning Studio',
  contextSubtitle,
  onKeyStatusLoaded,
}) => {
  // const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  // const onKeyStatusLoadedRef = useRef(onKeyStatusLoaded);
  // onKeyStatusLoadedRef.current = onKeyStatusLoaded;
  // const hasCheckedRef = useRef(false);

  // useEffect(() => {
  //   if (hasCheckedRef.current) return;
  //   hasCheckedRef.current = true;
  //
  //   getUserAiKey()
  //     .then((data) => {
  //       onKeyStatusLoadedRef.current?.(data);
  //       if (!data?.is_set || !data?.is_valid) {
  //         setIsModalOpen(true);
  //       }
  //     })
  //     .catch((err) => {
  //       console.warn('Could not verify user AI key in database:', err);
  //     });
  // }, []);

  // const handleKeyUpdated = (updated: UserAiKeyStatus) => {
  //   onKeyStatusLoadedRef.current?.(updated);
  //   if (updated?.is_set && updated?.is_valid) {
  //     setIsModalOpen(false);
  //   }
  // };

  // const handleModalClose = () => {
  //   setIsModalOpen(false);
  // };

  return (
    <>
      {children}
      {/* Gemini Key modal commented out
      <AiKeyModal
        isOpen={isModalOpen}
        onClose={handleModalClose}
        onKeyUpdated={handleKeyUpdated}
        contextTitle={`Google Gemini API Key for ${featureName}`}
        contextSubtitle={contextSubtitle}
      />
      */}
    </>
  );
};

export default InteractiveLearningGuard;
