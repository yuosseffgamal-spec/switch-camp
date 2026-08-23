import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://cnwazmsihnsbnqeqicao.supabase.co'
const supabaseAnonKey = 'sb_publishable_zMhjedgZJ47EDKMOhm1WkA_RGufyU_h'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)