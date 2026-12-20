import axios from 'axios'
import router from '../router'

const http = axios.create({ baseURL: '/api', timeout: 20000 })

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

http.interceptors.response.use(
  (res) => res.data,
  (err) => {
    const status = err.response?.status
    const msg = err.response?.data?.error || err.message || '请求失败'
    if (status === 401) {
      localStorage.removeItem('token')
      const cur = router.currentRoute.value.path
      if (cur !== '/login') router.push({ path: '/login', query: { redirect: cur } })
    }
    return Promise.reject(new Error(msg))
  }
)

export default http
