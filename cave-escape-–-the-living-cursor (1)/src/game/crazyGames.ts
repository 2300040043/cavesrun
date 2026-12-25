/**
 * Official CrazyGames HTML5 SDK v3 bridge.
 * Strictly uses documented CrazyGames SDK v3 APIs only:
 * - window.CrazyGames.SDK.init()
 * - window.CrazyGames.SDK.data.{getItem, setItem, removeItem, clear}
 * - window.CrazyGames.SDK.game.{loadingStart, loadingStop, gameplayStart, gameplayStop, happytime}
 * - window.CrazyGames.SDK.ad.requestAd
 *
 * Docs: https://docs.crazygames.com/sdk/html5-v3/data/
 */

interface CrazyGamesGameAPI {
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  loadingStart?: () => void;
  loadingStop?: () => void;
  happytime?: () => void;
}

interface CrazyGamesDataAPI {
  getItem?: (key: string) => string | null;
  setItem?: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
  clear?: () => void;
}

interface CrazyGamesAdCallbacks {
  adStarted?: () => void;
  adFinished?: () => void;
  adError?: (error: unknown) => void;
}

interface CrazyGamesAdAPI {
  requestAd?: (type: 'midgame' | 'rewarded', callbacks?: CrazyGamesAdCallbacks) => void;
}

interface CrazyGamesWindow extends Window {
  CrazyGames?: {
    SDK?: {
      environment?: string;
      init?: () => Promise<void>;
      game?: CrazyGamesGameAPI;
      data?: CrazyGamesDataAPI;
      ad?: CrazyGamesAdAPI;
    };
  };
}

export type CrazyGamesEnvironment = 'crazygames' | 'local' | 'disabled' | 'unavailable';

class CrazyGamesBridge {
  private initPromise: Promise<boolean> | null = null;
  private initSettled = false;
  private sdkReady = false;
  private dataModuleReady = false;
  private environment: CrazyGamesEnvironment = 'unavailable';
  private gameplayActive = false;
  private loadingActive = false;

  private get sdk() {
    return (window as CrazyGamesWindow).CrazyGames?.SDK;
  }

  /**
   * Initializes the official CrazyGames SDK v3 once and waits for completion
   * (preloading guest/account Data Module state). Safely detects the runtime
   * environment ('crazygames' | 'local' | 'disabled') and falls back cleanly
   * if the script is blocked or running on an external domain.
   */
  public init(timeoutMs = 8000): Promise<boolean> {
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const sdk = this.sdk;
      if (!sdk || typeof sdk.init !== 'function') {
        this.initSettled = true;
        this.sdkReady = false;
        this.dataModuleReady = false;
        this.environment = 'unavailable';
        return false;
      }

      try {
        await Promise.race([
          sdk.init(),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('CrazyGames SDK init timeout')), timeoutMs)
          ),
        ]);
        this.initSettled = true;

        const rawEnv = this.sdk?.environment;
        if (rawEnv === 'disabled') {
          this.environment = 'disabled';
          this.sdkReady = false;
          this.dataModuleReady = false;
          return false;
        }

        this.environment = rawEnv === 'local' ? 'local' : 'crazygames';
        this.sdkReady = true;

        // Verify the official Data Module is present and enabled (not throwing dataModuleDisabled)
        const data = this.sdk?.data;
        if (data && typeof data.getItem === 'function' && typeof data.setItem === 'function') {
          try {
            // Probe read only — never writes anything!
            data.getItem('flyingEyeball_save_v1');
            this.dataModuleReady = true;
          } catch (err) {
            // e.g. dataModuleDisabled in portal settings -> fall back cleanly
            console.warn('[CrazyGames] Data module unavailable, falling back to local storage:', err);
            this.dataModuleReady = false;
          }
        } else {
          this.dataModuleReady = false;
        }
        return this.sdkReady;
      } catch (err) {
        console.warn('[CrazyGames] SDK init failed or unavailable, using local fallback:', err);
        this.initSettled = true;
        this.sdkReady = false;
        this.dataModuleReady = false;
        this.environment = 'unavailable';
        return false;
      }
    })();

    return this.initPromise;
  }

  public isInitialized(): boolean {
    return this.initSettled;
  }

  public isSdkReady(): boolean {
    return this.sdkReady;
  }

  public getEnvironment(): CrazyGamesEnvironment {
    return this.environment;
  }

  public isCrazyGamesEnvironment(): boolean {
    return this.sdkReady && this.environment === 'crazygames';
  }

  /**
   * True when running with an active, enabled CrazyGames SDK v3 Data Module
   * (works for BOTH guest users and logged-in CrazyGames accounts!).
   */
  public isDataModuleAvailable(): boolean {
    return (
      this.sdkReady &&
      this.dataModuleReady &&
      Boolean(this.sdk?.data?.getItem && this.sdk?.data?.setItem)
    );
  }

  /**
   * Official CrazyGames Data Module read. Returns null if missing or unavailable.
   */
  public dataGetItem(key: string): { ok: boolean; value: string | null; error?: unknown } {
    if (!this.isDataModuleAvailable()) {
      return { ok: false, value: null };
    }
    try {
      const value = this.sdk!.data!.getItem!(key);
      return { ok: true, value: value ?? null };
    } catch (error) {
      console.warn('[CrazyGames] data.getItem error:', error);
      return { ok: false, value: null, error };
    }
  }

  /**
   * Official CrazyGames Data Module write (note: SDK automatically debounces ~1s).
   */
  public dataSetItem(key: string, value: string): { ok: boolean; error?: unknown } {
    if (!this.isDataModuleAvailable()) {
      return { ok: false };
    }
    try {
      this.sdk!.data!.setItem!(key, value);
      return { ok: true };
    } catch (error) {
      console.warn('[CrazyGames] data.setItem error:', error);
      return { ok: false, error };
    }
  }

  public dataRemoveItem(key: string): boolean {
    if (!this.isDataModuleAvailable() || !this.sdk?.data?.removeItem) return false;
    try {
      this.sdk.data.removeItem(key);
      return true;
    } catch (error) {
      console.warn('[CrazyGames] data.removeItem error:', error);
      return false;
    }
  }

  public dataClear(): boolean {
    if (!this.isDataModuleAvailable() || !this.sdk?.data?.clear) return false;
    try {
      this.sdk.data.clear();
      return true;
    } catch (error) {
      console.warn('[CrazyGames] data.clear error:', error);
      return false;
    }
  }

  public loadingStart(): void {
    if (this.loadingActive) return;
    this.loadingActive = true;
    if (!this.sdkReady) return;
    try {
      this.sdk?.game?.loadingStart?.();
    } catch {
      // Safe no-op outside CrazyGames
    }
  }

  public loadingStop(): void {
    if (!this.loadingActive) return;
    this.loadingActive = false;
    if (!this.sdkReady) return;
    try {
      this.sdk?.game?.loadingStop?.();
    } catch {
      // Safe no-op outside CrazyGames
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    if (!this.sdkReady) return;
    try {
      this.sdk?.game?.gameplayStart?.();
    } catch {
      // Safe no-op outside CrazyGames
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    if (!this.sdkReady) return;
    try {
      this.sdk?.game?.gameplayStop?.();
    } catch {
      // Safe no-op outside CrazyGames
    }
  }

  public happytime(): void {
    if (!this.sdkReady) return;
    try {
      this.sdk?.game?.happytime?.();
    } catch {
      // Safe no-op outside CrazyGames
    }
  }

  public requestMidgameAd(onPause: () => void, onResume: () => void): void {
    if (!this.sdkReady) {
      onResume();
      return;
    }
    const requestAd = this.sdk?.ad?.requestAd;
    if (!requestAd) {
      onResume();
      return;
    }
    try {
      requestAd('midgame', {
        adStarted: onPause,
        adFinished: onResume,
        adError: onResume,
      });
    } catch {
      onResume();
    }
  }

  public requestRewardedAd(onReward: () => void, onPause: () => void, onResume: () => void): boolean {
    if (!this.sdkReady) return false;
    const requestAd = this.sdk?.ad?.requestAd;
    if (!requestAd) return false;
    try {
      requestAd('rewarded', {
        adStarted: onPause,
        adFinished: () => {
          onReward();
          onResume();
        },
        adError: onResume,
      });
      return true;
    } catch {
      onResume();
      return false;
    }
  }
}

export const crazyGames = new CrazyGamesBridge();
