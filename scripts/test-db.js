const mysql = require('mysql2/promise');
const db = require('../db/connection');
require('dotenv').config();

async function testConnection() {
  console.log('🔍 Testing Waris Punjab De Database Layer...');
  console.log('Configuration:', {
    host: process.env.MYSQL_HOST || 'localhost',
    port: process.env.MYSQL_PORT || 3306,
    user: process.env.MYSQL_USER || 'root',
    database: process.env.MYSQL_DATABASE || 'waris_punjab_de'
  });

  const status = await db.initDatabase();
  console.log('Database Init Result:', status);

  console.log('\n--- Testing Voter List Retrieval (Strict Privacy - No Phone Numbers) ---');
  const votesData = await db.getVotes({ page: 1, limit: 10 });
  console.log(`Retrieved ${votesData.votes.length} voters (Page 1 of ${votesData.pagination.totalPages}):`);
  votesData.votes.forEach((v, idx) => {
    console.log(` [${idx + 1}] Name: ${v.name.padEnd(25)} | City: ${v.city.padEnd(16)} | Phone Exposed? ${v.phone ? '❌ YES (VULNERABILITY)' : '✅ NO (SECURE)'}`);
  });

  console.log('\n--- Testing News Retrieval ---');
  const news = await db.getNewsArticles({ source: 'all', limit: 5 });
  console.log(`Retrieved ${news.length} news articles.`);
  news.forEach(n => {
    console.log(` • [${n.source_name}] ${n.title.substring(0, 60)}...`);
  });

  console.log('\n--- Testing Voting Statistics ---');
  const stats = await db.getVoteStats();
  console.log('Total Votes:', stats.totalVotes);
  console.log('Top Cities:', stats.topCities);

  console.log('\n✨ Database layer verification complete!');
  process.exit(0);
}

testConnection().catch(err => {
  console.error('Test DB failed:', err);
  process.exit(1);
});
