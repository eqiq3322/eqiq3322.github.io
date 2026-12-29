// Decode each column independently. Signed changes are zigzag varints;
// a stored value of -1 marks a missing reading. Precision is 0.001.
const jobs=new Map();
onmessage=async ({data:{key,serial,count,columns,cancel}})=>{
 if(cancel){jobs.get(key)?.abort();return}
 const controller=new AbortController();
 jobs.set(key,controller);
 try{
  const res=await fetch('data/'+key+'.bin',{signal:controller.signal});
  if(!res.ok)throw Error('Missing data file');
  const bytes=new Uint8Array(await res.arrayBuffer());
  let i=0;
  const arrays=columns.map(()=>{
   const data=new Float64Array(count);
   let last=0;
   for(let n=0;n<count;n++){
    let z=bytes[i++];
    if(z&128){
     z=(z&127)|(bytes[i++]<<7);
     if(z&16384)z=(z&16383)|(bytes[i++]<<14);
    }
    last+=(z>>>1)^-(z&1);
    data[n]=last===-1?NaN:last/1000;
   }
   return data;
  });
  if(i!==bytes.length)throw Error('Invalid data length');
  postMessage({key,serial,columns,arrays},arrays.map(a=>a.buffer));
 }catch(error){
  if(!controller.signal.aborted)postMessage({key,serial,error:error.message});
 }finally{
  if(jobs.get(key)===controller)jobs.delete(key);
 }
};
