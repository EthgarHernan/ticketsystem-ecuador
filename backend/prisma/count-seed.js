const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const counts = {
    RoleDefinition: await prisma.roleDefinition.count(),
    Permission: await prisma.permission.count(),
    RolePermission: await prisma.rolePermission.count(),
    Party: await prisma.party.count(),
    PartyAuth: await prisma.partyAuth.count(),
    RefreshToken: await prisma.refreshToken.count(),
    NaturalPerson: await prisma.naturalPerson.count(),
    LegalEntity: await prisma.legalEntity.count(),
    PartyRole: await prisma.partyRole.count(),
    EmploymentContract: await prisma.employmentContract.count(),
    CustomerProfile: await prisma.customerProfile.count(),
    PartyRelationship: await prisma.partyRelationship.count(),
    Taxonomy: await prisma.taxonomy.count(),
    TaxonomyTerm: await prisma.taxonomyTerm.count(),
    Venue: await prisma.venue.count(),
    EventTerm: await prisma.eventTerm.count(),
    EventSchedule: await prisma.eventSchedule.count(),
    EventPaymentConfig: await prisma.eventPaymentConfig.count(),
    Event: await prisma.event.count(),
    TicketType: await prisma.ticketType.count(),
    TaxRate: await prisma.taxRate.count(),
    FeeType: await prisma.feeType.count(),
    EventFeeConfig: await prisma.eventFeeConfig.count(),
    OrderFeeDetail: await prisma.orderFeeDetail.count(),
    Promotion: await prisma.promotion.count(),
    Order: await prisma.order.count(),
    CashRegister: await prisma.cashRegister.count(),
    CashShift: await prisma.cashShift.count(),
    VaultTransfer: await prisma.vaultTransfer.count(),
    CashierDifference: await prisma.cashierDifference.count(),
    ElectronicInvoice: await prisma.electronicInvoice.count(),
    Ticket: await prisma.ticket.count(),
    AccountingAccount: await prisma.accountingAccount.count(),
    JournalEntry: await prisma.journalEntry.count(),
    JournalEntryLine: await prisma.journalEntryLine.count(),
    Expense: await prisma.expense.count(),
    SystemSetting: await prisma.systemSetting.count(),
    NewsletterSubscriber: await prisma.newsletterSubscriber.count(),
    BannerSponsor: await prisma.bannerSponsor.count(),
  };

  console.log(JSON.stringify(counts, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
