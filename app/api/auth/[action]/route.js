import {customerGet,customerPost} from '../../../../lib/customer-auth';
export const runtime='nodejs';
export async function GET(req,{params}){return customerGet(req,(await params).action);}
export async function POST(req,{params}){return customerPost(req,(await params).action);}
