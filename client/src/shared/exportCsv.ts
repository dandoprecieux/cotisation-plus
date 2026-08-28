// Simple CSV exporter for contributions
// Returns a CSV string with a header row and one line per contribution.
// Fields: id, contributorName, amount, message, createdAt
export function contributionsToCsv(contributions: Array<{id:number;contributorName:string;amount:number;message?:string;createdAt:string}>): string {
  const header = ['id','contributorName','amount','message','createdAt'];
  const rows = contributions.map(c => [
    c.id,
    c.contributorName,
    c.amount,
    c.message ?? '',
    c.createdAt
  ].join(','));
  return [header.join(','), ...rows].join('\n');
}
