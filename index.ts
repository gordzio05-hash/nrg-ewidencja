import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", {status:405});
  const authHeader=req.headers.get("Authorization");
  if (!authHeader) return Response.json({error:"Brak autoryzacji."},{status:401});
  const url=Deno.env.get("SUPABASE_URL")!, anon=Deno.env.get("SUPABASE_ANON_KEY")!, service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const callerClient=createClient(url,anon,{global:{headers:{Authorization:authHeader}}});
  const {data:{user},error:userError}=await callerClient.auth.getUser();
  if(userError||!user)return Response.json({error:"Nieprawidłowa sesja."},{status:401});
  const admin=createClient(url,service);
  const {data:caller}=await admin.from("profiles").select("role,active").eq("id",user.id).single();
  if(!caller?.active||caller.role!=="manager")return Response.json({error:"Tylko aktywny kierownik może dodawać pracowników."},{status:403});
  let body:{full_name?:string;email?:string};try{body=await req.json()}catch{return Response.json({error:"Nieprawidłowe dane."},{status:400})}
  const full_name=String(body.full_name??"").trim(),email=String(body.email??"").trim().toLowerCase();
  if(!full_name||full_name.length>120||! /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email))return Response.json({error:"Podaj prawidłowe imię, nazwisko i e-mail."},{status:400});
  const {data,error}=await admin.auth.admin.inviteUserByEmail(email,{data:{full_name}});
  if(error||!data.user)return Response.json({error:error?.message||"Nie udało się utworzyć konta."},{status:400});
  const {error:insertError}=await admin.from("profiles").insert({id:data.user.id,full_name,role:"employee",active:true});
  if(insertError){await admin.auth.admin.deleteUser(data.user.id);return Response.json({error:"Nie udało się utworzyć profilu: "+insertError.message},{status:500})}
  return Response.json({success:true,employee_id:data.user.id});
});
