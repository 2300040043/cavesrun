/**
 * Strict non-negative coin wallet manager.
 * Guarantees balances never go negative or accept invalid/NaN values.
 */
export class WalletManager {
  private balance = 0;

  constructor(initialBalance: number) {
    this.balance = this.sanitize(initialBalance);
  }

  private sanitize(amount: number): number {
    if (!Number.isFinite(amount)) return 0;
    return Math.max(0, Math.floor(amount));
  }

  public getBalance(): number {
    return this.balance;
  }

  public canAfford(price: number): boolean {
    const safePrice = this.sanitize(price);
    return this.balance >= safePrice;
  }

  public addCoins(amount: number): number {
    const safeAmount = this.sanitize(amount);
    if (safeAmount <= 0) return this.balance;
    this.balance += safeAmount;
    return this.balance;
  }

  public spendCoins(price: number): boolean {
    const safePrice = this.sanitize(price);
    if (safePrice <= 0) return true;
    if (this.balance < safePrice) return false;
    this.balance -= safePrice;
    return true;
  }
}
