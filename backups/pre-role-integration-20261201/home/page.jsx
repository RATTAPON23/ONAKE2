"use client" ;

import React from 'react' ;
import LoginPage from './loginpage' ;
import Navbarlogin from "../../app/components/Navbarlogin";


export default function Homepage() {
  return (
    <>
     <Navbarlogin/>
    <div>
      <LoginPage/>
    </div>
    </>
  )
}
