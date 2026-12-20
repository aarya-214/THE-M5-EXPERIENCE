import { useCallback, useEffect, useState } from 'react';
import {
  AMBIENT_LIGHT_PRESETS,
  DEFAULT_AMBIENT_SETTINGS,
  DEFAULT_CUSTOMIZATION,
  FACTORY_CUSTOMIZATION,
  loadPersistedUserConfig,
  savePersistedUserConfig,
} from './data/customizationCatalog';
import { QUALITY_PRESETS } from './data/vehicleManifest';
import { useVehicleSimulation } from './systems/vehicle/useVehicleSimulation';
import ShowroomScene from './scenes/ShowroomScene';
import ShowroomOverlay from './components/layout/ShowroomOverlay';
import LoadingScreen from './components/ui/LoadingScreen';
import ErrorFallback from './components/ui/ErrorFallback';

export default function App() {
  const [activePreset, setActivePreset] = useState('front');
  const [presetTrigger, setPresetTrigger] = useState(0);
  const [seatTrigger, setSeatTrigger] = useState(0);
  const [qualityId, setQualityId] = useState('balanced');
  const [studioThemeId, setStudioThemeId] = useState(
    () => loadPersistedUserConfig().studioThemeId
  );
  const [customization, setCustomization] = useState(
    () => loadPersistedUserConfig().customization
  );
  const [modelReady, setModelReady] = useState(false);
  const [vehicleReport, setVehicleReport] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const quality = QUALITY_PRESETS[qualityId] || QUALITY_PRESETS.balanced;

  useEffect(() => {
    savePersistedUserConfig(customization, studioThemeId);
  }, [customization, studioThemeId]);

  const handleUpdateCustomization = useCallback((patch) => {
    setCustomization((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateAmbient = useCallback((ambientPatch, nextPresetId) => {
    setCustomization((prev) => ({
      ...prev,
      ...(nextPresetId !== undefined ? { ambientLightingId: nextPresetId } : {}),
      ambientSettings: {
        ...(prev.ambientSettings || DEFAULT_AMBIENT_SETTINGS),
        ...ambientPatch,
      },
    }));
  }, []);

  const sim = useVehicleSimulation({
    onUpdateAmbient: handleUpdateAmbient,
    onSelectAmbientLighting: (ambientLightingId) =>
      setCustomization((prev) => {
        const preset = AMBIENT_LIGHT_PRESETS.find((a) => a.id === ambientLightingId);
        const cur = prev.ambientSettings || DEFAULT_AMBIENT_SETTINGS;
        const primary = preset?.primaryHex || '#1c69d4';
        const isOff = ambientLightingId === 'off';
        return {
          ...prev,
          ambientLightingId,
          ambientSettings: {
            ...cur,
            enabled: !isOff,
            globalHex: isOff ? cur.globalHex : primary,
            zones: isOff
              ? cur.zones
              : {
                  dashboard: primary,
                  frontDoors: primary,
                  rearDoors: primary,
                  console:
                    ambientLightingId === 'm-tri' ? preset?.secondaryHex || '#e22718' : primary,
                  footwells: primary,
                },
          },
        };
      }),
  });

  const handleSelectPreset = useCallback(
    (presetId) => {
      sim.setActiveSeat(null);
      sim.setCameraMode('orbit');
      setActivePreset(presetId);
      setPresetTrigger((n) => n + 1);
    },
    [sim]
  );

  const handleSelectSeat = useCallback(
    (seatId) => {
      sim.setCameraMode('orbit');
      sim.setActiveSeat(seatId);
      setSeatTrigger((n) => n + 1);
    },
    [sim]
  );

  const handleExitVehicle = useCallback(() => {
    sim.setActiveSeat(null);
    sim.setCameraMode('orbit');
    setActivePreset('hero');
    setPresetTrigger((n) => n + 1);
  }, [sim]);

  const handleResetSection = useCallback((section) => {
    if (section === 'paint') {
      setCustomization((prev) => ({
        ...prev,
        paintId: FACTORY_CUSTOMIZATION.paintId,
        paintFinish: FACTORY_CUSTOMIZATION.paintFinish,
        customPaintHex: FACTORY_CUSTOMIZATION.customPaintHex,
        bonnetStyleId: FACTORY_CUSTOMIZATION.bonnetStyleId,
        mirrorCapStyleId: FACTORY_CUSTOMIZATION.mirrorCapStyleId,
      }));
    } else if (section === 'wheels') {
      setCustomization((prev) => ({
        ...prev,
        wheelColorId: FACTORY_CUSTOMIZATION.wheelColorId,
        wheelFinish: FACTORY_CUSTOMIZATION.wheelFinish,
        caliperColorId: FACTORY_CUSTOMIZATION.caliperColorId,
        discStyleId: FACTORY_CUSTOMIZATION.discStyleId,
      }));
    } else if (section === 'interior') {
      setCustomization((prev) => ({
        ...prev,
        interiorSeatId: FACTORY_CUSTOMIZATION.interiorSeatId,
        interiorTrimId: FACTORY_CUSTOMIZATION.interiorTrimId,
        interiorAccentId: FACTORY_CUSTOMIZATION.interiorAccentId,
        ambientLightingId: FACTORY_CUSTOMIZATION.ambientLightingId,
        ambientSettings: FACTORY_CUSTOMIZATION.ambientSettings,
      }));
    }
  }, []);

  const handleResetAll = useCallback(() => {
    setCustomization(FACTORY_CUSTOMIZATION);
  }, []);

  const handleModelReady = useCallback((report) => {
    setVehicleReport(report);
    setModelReady(true);
    setLoadError(null);
  }, []);

  const handleError = useCallback((error) => {
    setLoadError(error);
    setModelReady(false);
  }, []);

  const handleRetry = useCallback(() => {
    setLoadError(null);
    setModelReady(false);
    setReloadKey((k) => k + 1);
  }, []);

  return (
    <main className={`app-shell theme-${studioThemeId}`}>
      <ShowroomScene
        quality={quality}
        studioThemeId={studioThemeId}
        customization={customization}
        sim={sim}
        activePreset={activePreset}
        presetTrigger={presetTrigger}
        seatTrigger={seatTrigger}
        modelReady={modelReady}
        onModelReady={handleModelReady}
        onError={handleError}
        reloadKey={reloadKey}
      />

      <ShowroomOverlay
        activePreset={activePreset}
        onSelectPreset={handleSelectPreset}
        onSelectSeat={handleSelectSeat}
        onExitVehicle={handleExitVehicle}
        qualityId={qualityId}
        onSelectQuality={setQualityId}
        studioThemeId={studioThemeId}
        onSelectStudioTheme={setStudioThemeId}
        vehicleReport={vehicleReport}
        customization={customization}
        onUpdateCustomization={handleUpdateCustomization}
        onUpdateAmbient={handleUpdateAmbient}
        onResetSection={handleResetSection}
        onResetAll={handleResetAll}
        sim={sim}
      />

      {!loadError && <LoadingScreen visible={!modelReady} />}
      <ErrorFallback error={loadError} onRetry={handleRetry} />
    </main>
  );
}
