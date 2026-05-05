#!/bin/bash
# ═══════════════════════════════════════════════════════════════════
# ExamsPro — Deploy Supabase Edge Functions
# Run this script ONCE after setting up your Supabase project
# ═══════════════════════════════════════════════════════════════════

set -e

echo "🚀 ExamsPro Edge Function Deployer"
echo "═══════════════════════════════════"

# Check Supabase CLI is installed
if ! command -v supabase &> /dev/null; then
  echo "❌ Supabase CLI not found. Install it:"
  echo "   npm install -g supabase"
  echo "   OR: brew install supabase/tap/supabase"
  exit 1
fi

echo "✅ Supabase CLI found"

# Project ref from URL: bdsytkhbndqwnkjygips
PROJECT_REF="bdsytkhbndqwnkjygips"

echo ""
echo "📋 Before running this script, you need:"
echo "   1. Your Anthropic API key"
echo "   2. A Resend API key (get free at resend.com)"
echo "   3. Your sender email (must be verified in Resend)"
echo ""

# Link to project
echo "🔗 Linking to Supabase project..."
supabase link --project-ref $PROJECT_REF

echo ""
echo "🔑 Setting secrets (you will be prompted for values)..."
echo ""

# Set Anthropic key
read -p "Enter your Anthropic API key: " ANTHROPIC_KEY
supabase secrets set ANTHROPIC_API_KEY="$ANTHROPIC_KEY"
echo "✅ Anthropic key set"

# Set Resend key
read -p "Enter your Resend API key (leave blank to skip email): " RESEND_KEY
if [ -n "$RESEND_KEY" ]; then
  supabase secrets set RESEND_API_KEY="$RESEND_KEY"
  read -p "Enter your from email (e.g. noreply@yourdomain.com): " FROM_EMAIL
  supabase secrets set FROM_EMAIL="$FROM_EMAIL"
  echo "✅ Email keys set"
else
  echo "⏭  Email skipped (AI grading will still work)"
fi

echo ""
echo "🚢 Deploying Edge Functions..."

# Deploy AI grading function
echo "  → Deploying ai-grade..."
supabase functions deploy ai-grade --no-verify-jwt

# Deploy email function
echo "  → Deploying send-email..."
supabase functions deploy send-email --no-verify-jwt

echo ""
echo "✅ Edge Functions deployed successfully!"
echo ""
echo "📊 Your endpoints:"
echo "   AI Grade:   https://$PROJECT_REF.supabase.co/functions/v1/ai-grade"
echo "   Send Email: https://$PROJECT_REF.supabase.co/functions/v1/send-email"
echo ""
echo "🎉 ExamsPro backend is ready!"
echo ""
echo "Next steps:"
echo "  1. Run supabase_schema.sql in your Supabase SQL Editor"
echo "  2. Deploy the frontend to Netlify/Vercel"
echo "  3. Log in at your site URL → triple-click footer → admin123"
echo "  4. Change admin password in Site Settings"
