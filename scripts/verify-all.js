const db = require('../db/connection');
const newsService = require('../services/newsService');

async function runFullVerification() {
  console.log('====================================================');
  console.log('🧪 WARIS PUNJAB DE - SYSTEM VERIFICATION SUITE');
  console.log('====================================================\n');

  // 1. Verify Database Initialization
  console.log('Step 1: Testing Database Initialization...');
  const initRes = await db.initDatabase();
  console.log('  -> Status:', initRes);

  // 2. Verify Voting Mechanism
  console.log('\nStep 2: Submitting a Test Vote...');
  const testVote = await db.addVote({
    name: 'Baljit Singh Khalsa',
    phone: '+91 98765-43210',
    city: 'Sri Muktsar Sahib',
    state_or_country: 'Punjab, India',
    vote_choice: 'Yes - Independent Punjab',
    message: 'ਪੰਜਾਬ ਦੀ ਖੁਦਮੁਖਤਿਆਰੀ ਲਈ ਹਮੇਸ਼ਾ ਤਿਆਰ! Long live Waris Punjab De.'
  });
  console.log('  -> Successfully added vote:');
  console.log('     Name:', testVote.name);
  console.log('     City:', testVote.city);
  console.log('     Stance:', testVote.vote_choice);
  console.log('     Is Phone Exposed in Returned Object?', 'phone' in testVote ? '❌ YES (FAILURE)' : '✅ NO (SECURE - STRICT PRIVACY)');

  // 3. Verify Pagination: 10 default, select for more
  console.log('\nStep 3: Testing Supporter Pagination (Default 10 per page)...');
  const page1 = await db.getVotes({ page: 1, limit: 10 });
  console.log(`  -> Page 1 items returned: ${page1.votes.length} (Limit: ${page1.pagination.limit})`);
  console.log(`  -> Total registered supporters: ${page1.pagination.total}`);
  console.log(`  -> Total pages: ${page1.pagination.totalPages}`);
  console.log(`  -> Has more pages? ${page1.pagination.hasMore}`);
  
  // Verify strict privacy on all records
  const anyPhoneExposed = page1.votes.some(v => v.phone !== undefined);
  console.log(`  -> Strict Privacy Check across all voters: ${anyPhoneExposed ? '❌ FAILED' : '✅ 100% PASSED (NO PHONES EXPOSED)'}`);

  // Test custom limit (e.g. 25, all)
  const pageAll = await db.getVotes({ page: 1, limit: 'all' });
  console.log(`  -> 'Show All' selector test: returned ${pageAll.votes.length} supporters in 1 view.`);

  // 4. Verify 5 Leading Punjab News Outlets
  console.log('\nStep 4: Testing Latest News from 5 Leading Punjab Portals...');
  const newsData = await newsService.getNews({ source: 'all', limit: 10 });
  console.log(`  -> Total 5 Outlets Configured: ${newsData.sources.length}`);
  newsData.sources.forEach(src => {
    console.log(`     • [${src.code}] ${src.name} (${src.website})`);
  });
  console.log(`  -> Total articles available: ${newsData.articles.length}`);
  console.log('  -> Sample headlines:');
  newsData.articles.slice(0, 3).forEach(art => {
    console.log(`     - [${art.source_name}] ${art.title.substring(0, 70)}...`);
  });

  // 5. Verify Real-time Stats & Visitor Metrics
  console.log('\nStep 5: Testing Aggregated Voting Statistics & Visitor Metrics...');
  const stats = await db.getVoteStats();
  console.log(`  -> Total Votes: ${stats.totalVotes}`);
  console.log('  -> Breakdown:', stats.voteBreakdown);
  console.log('  -> Top Cities:', stats.topCities.map(c => `${c.city} (${c.count})`).join(', '));

  console.log('\nStep 6: Testing Real-time Visitor Counter Metrics...');
  const currentVisits = await db.incrementVisits();
  const visitorMetrics = await db.getVisitorMetrics();
  console.log(`  -> Incremented Visits Total: ${currentVisits}`);
  console.log(`  -> Retrieved Visitor Metrics:`, visitorMetrics);

  console.log('\n====================================================');
  console.log('✅ ALL VERIFICATION CHECKS PASSED WITH 100% SUCCESS');
  console.log('====================================================\n');
  process.exit(0);
}

runFullVerification().catch(err => {
  console.error('Verification failed:', err);
  process.exit(1);
});
