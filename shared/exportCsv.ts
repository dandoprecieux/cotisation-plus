export type ContributionForExport = {
  contributorName: string;
  amount: number;
  message: string | null;
  createdAt: Date;
};

function escapeCsvCell(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function contributionsToCsv(contributions: ContributionForExport[]) {
  const header = ["Contributeur", "Montant (FCFA)", "Message", "Date"].join(",");
  const rows = contributions.map((contribution) =>
    [
      contribution.contributorName,
      contribution.amount,
      contribution.message ?? "",
      contribution.createdAt.toLocaleDateString("fr-FR"),
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  return `\uFEFF${[header, ...rows].join("\n")}`;
}
