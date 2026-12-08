import { NextRequest, NextResponse } from "next/server"
import Stripe from "stripe"
import { requireAdmin } from "@/lib/adminGuard"

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!,{apiVersion:"2026-04-22.dahlia"})

export async function GET(req: NextRequest){
  const denied = requireAdmin(req)
  if (denied) return denied
  try{
    const subscriptions=await stripe.subscriptions.list({status:"active",limit:100})
    return NextResponse.json({activeSubscriptions:subscriptions.data.length})
  }catch(error){
    return NextResponse.json({activeSubscriptions:0,error:"Stripe error"},{status:500})
  }
}
